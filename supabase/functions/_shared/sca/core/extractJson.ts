/**
 * Every complete `{…}` inside the first JSON array of a reply, even when the reply was cut off
 * (token limit) before the array closed — so a long, truncated answer still keeps what it got to.
 */
export function extractCompleteObjects(raw: string): unknown[] {
  const text = raw.trim();
  const fieldsAt = text.search(/"(?:fields|items)"\s*:\s*\[/);
  const arrayAt = fieldsAt >= 0 ? text.indexOf("[", fieldsAt) : text.indexOf("[");
  if (arrayAt < 0) return [];
  const out: unknown[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = arrayAt + 1; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === "\"") inString = false;
      continue;
    }
    if (ch === "\"") inString = true;
    else if (ch === "{" || ch === "[") {
      if (depth === 0 && ch === "{") start = i;
      depth += 1;
    } else if (ch === "}" || ch === "]") {
      if (depth === 0) break; // the array itself closed
      depth -= 1;
      if (depth === 0 && ch === "}" && start >= 0) {
        try {
          out.push(JSON.parse(text.slice(start, i + 1)));
        } catch {
          // a broken item; keep going with the rest
        }
        start = -1;
      }
    }
  }
  return out;
}

/** Pull the first JSON object or array out of a model reply. */
export function extractJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.search(/[[{]/);
    if (start < 0) return null;
    const open = trimmed[start];
    const close = open === "[" ? "]" : "}";
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === "\"") inString = false;
        continue;
      }
      if (ch === "\"") {
        inString = true;
        continue;
      }
      if (ch === open) depth += 1;
      else if (ch === close) {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(trimmed.slice(start, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }
}

/**
 * Close a JSON reply that was cut off by the token limit: finish the string, drop a dangling key or comma, close every
 * bracket. The last value may be half written, so use it only where that is acceptable (the analysis, which the user reviews).
 */
export function parseTruncatedJson(raw: string): unknown {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "");
  const from = text.search(/[[{]/);
  if (from < 0) return null;
  return closeJson(text.slice(from));
}

function closeJson(text: string): unknown {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (const ch of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === "\"") inString = false;
      continue;
    }
    if (ch === "\"") inString = true;
    else if (ch === "{") stack.push("}");
    else if (ch === "[") stack.push("]");
    else if (ch === "}" || ch === "]") stack.pop();
  }
  if (stack.length === 0 && !inString) return null;
  let body = text;
  if (escaped) body = body.slice(0, -1);
  if (inString) body += "\"";
  // A key with no value yet ("title":), or a trailing comma, would not parse.
  body = body.replace(/,?\s*"(?:[^"\\]|\\.)*"\s*:\s*$/, "").replace(/,\s*$/, "");
  try {
    return JSON.parse(body + stack.reverse().join(""));
  } catch {
    return null;
  }
}
