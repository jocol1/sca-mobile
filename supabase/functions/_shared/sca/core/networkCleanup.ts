import { extractJson } from "./extractJson.ts";

/**
 * "AI gộp & dọn": every person around one contact (on the network and only mentioned) goes to the AI, which says who is
 * the same person and which lines are not a person at all. Nothing changes until the user confirms the plan.
 */
export type CleanupPerson = {
  /** N1, N2… for people on the network; M1, M2… for people only mentioned. */
  id: string;
  group: "network" | "mentioned";
  label: string;
  /** Their role on the network, or the whole mentioned sentence. */
  detail?: string;
};

export type CleanupPlan = {
  merges: { keep: string; drops: string[]; reason: string }[];
  junk: { id: string; reason: string }[];
};

export const NETWORK_CLEANUP_MAX = 80;

export const SCA_NETWORK_CLEANUP_PROMPT = `Bạn dọn danh sách người quanh MỘT hồ sơ Smart Contact. Mỗi dòng: mã, nhóm, tên và điều đã biết.
Mã N… là người trong mạng lưới (đã có vai trò). Mã M… là người chỉ được nhắc đến.

Trả JSON đúng dạng:
{"merge":[{"keep":"N1","drop":["M2","M4"],"reason":"cùng là Nguyễn Thắng Cảnh"}],"junk":[{"id":"M5","reason":"là địa danh, không phải người"}]}

merge — các dòng là CÙNG MỘT NGƯỜI:
- Chỉ gộp khi chắc: cùng họ tên; biệt danh và tên thật của cùng người ("A Cảnh Q7 (Nguyễn Thắng Cảnh)" và "Anh Nguyễn Thắng Cảnh"); cùng tên gọi và cùng chức vụ / đơn vị.
- Chỉ trùng một chữ tên ("Anh Tuấn" và "Ông Lê Minh Tuấn") mà không có gì khác khớp thì KHÔNG gộp.
- keep: ưu tiên mã N (người trong mạng lưới). Nhiều mã N thì chọn dòng có tên đầy đủ nhất. Chỉ khi cả nhóm đều là M mới chọn M có tên đầy đủ nhất.
- Mỗi mã chỉ xuất hiện một lần trong toàn bộ kết quả.

junk — dòng KHÔNG phải một người cụ thể:
- địa danh ("Đà Nẵng", "Nguyên Đà Nẵng"), câu mô tả ("đang ở Quận 7"), lời giới thiệu ("Luật sư Đông giới thiệu"), nhóm chung không có tên riêng ("Lãnh đạo quận 7, Nhà Bè"), chữ vô nghĩa.
- Một nhóm có tên riêng ("Vợ chồng Vũ CAGT Nam Sài Gòn") là người, không phải junk.
- Đã đưa một mã vào merge thì không đưa vào junk.

Không chắc thì bỏ qua. reason: một câu ngắn tiếng Việt. Không có gì thì trả {"merge":[],"junk":[]}.`;

export function networkCleanupUserMessage(people: readonly CleanupPerson[]): string {
  return people
    .slice(0, NETWORK_CLEANUP_MAX)
    .map((person) => {
      const group = person.group === "network" ? "mạng lưới" : "được nhắc";
      const detail = person.detail?.trim() && person.detail.trim() !== person.label.trim() ? ` — ${person.detail.trim().slice(0, 300)}` : "";
      return `${person.id} [${group}] ${person.label.trim().slice(0, 160)}${detail}`;
    })
    .join("\n");
}

const text = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/**
 * The AI's plan, made safe: only known ids, each used once, a person on the network kept over one only mentioned,
 * and nothing both merged and thrown away.
 */
export function parseNetworkCleanup(raw: string, people: readonly CleanupPerson[]): CleanupPlan {
  const data = extractJson(raw) as { merge?: unknown; junk?: unknown } | null;
  const byId = new Map(people.map((person) => [person.id, person]));
  const used = new Set<string>();
  const merges: CleanupPlan["merges"] = [];
  for (const item of Array.isArray(data?.merge) ? data.merge : []) {
    const row = (item ?? {}) as { keep?: unknown; drop?: unknown; reason?: unknown };
    const ids = [text(row.keep, 8), ...(Array.isArray(row.drop) ? row.drop : [row.drop]).map((id) => text(id, 8))].filter(
      (id, index, all) => byId.has(id) && !used.has(id) && all.indexOf(id) === index,
    );
    if (ids.length < 2) continue;
    // Keep someone on the network when the group has one: the first network id the AI named, else its pick.
    const keep = ids.find((id) => byId.get(id)!.group === "network") ?? ids[0]!;
    const drops = ids.filter((id) => id !== keep);
    ids.forEach((id) => used.add(id));
    merges.push({ keep, drops, reason: text(row.reason) });
  }
  const junk: CleanupPlan["junk"] = [];
  for (const item of Array.isArray(data?.junk) ? data.junk : []) {
    const row = (item ?? {}) as { id?: unknown; reason?: unknown };
    const id = text(row.id, 8);
    if (!byId.has(id) || used.has(id)) continue;
    used.add(id);
    junk.push({ id, reason: text(row.reason) });
  }
  return { merges, junk };
}
