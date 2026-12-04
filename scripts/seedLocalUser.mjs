// Local test account plus a few Smart people, created through sca-api. Needs `supabase functions serve`.
import { localStack } from "./localStack.mjs";

export const TEST_EMAIL = "tester@smartcontact.app";
export const TEST_PASSWORD = "local-test-only-123";

const status = localStack();
const api = status.API_URL;
const json = { "content-type": "application/json" };

await fetch(`${api}/auth/v1/admin/users`, {
  method: "POST",
  headers: { ...json, apikey: status.SERVICE_ROLE_KEY, authorization: `Bearer ${status.SERVICE_ROLE_KEY}` },
  body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD, email_confirm: true }),
});
const login = await (
  await fetch(`${api}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { ...json, apikey: status.ANON_KEY },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  })
).json();
if (!login.access_token) throw new Error("Test login failed.");
const headers = { ...json, apikey: status.ANON_KEY, authorization: `Bearer ${login.access_token}` };

const field = (key, value) => ({ key, value, kind: "fact", excerpt: "" });
const people = [
  ["Nguyễn Văn An", "Anh An", "0901 111 222", "Giám đốc", "Công ty Hoà Bình"],
  ["Trần Thị Bích", "", "0902 333 444", "Trưởng phòng mua hàng", "Nam Việt Group"],
  ["Lê Quốc Cường", "Cường BĐS", "", "Chủ đầu tư", ""],
];
for (const [name, alias, phone, title, company] of people) {
  const fields = [field("full_name", name), ...[["alias", alias], ["phone", phone], ["title", title], ["company", company]].filter(([, v]) => v).map(([k, v]) => field(k, v))];
  const res = await fetch(`${api}/functions/v1/sca-api/dossiers`, { method: "POST", headers, body: JSON.stringify({ sourceText: name, fields }) });
  console.log(res.status, name, res.ok ? "" : await res.text());
}
