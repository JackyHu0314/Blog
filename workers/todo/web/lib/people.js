// The two people on a couple board. Items say whose they are with who: "a", "b" or "both" (no who = anybody); the names
// shown for a and b are in the board's settings (nameA, nameB), so renaming someone never touches the items
export const WHO = ["a", "b", "both"];
export const namesOf = (doc) => ({ a: doc?.settings?.nameA || "他", b: doc?.settings?.nameB || "她", both: "一起" });
export const whoName = (doc, who) => namesOf(doc)[who] ?? "";

/** A new item typed as "@name title" (or "@一起 title") goes to that person: returns { title, who } */
export function parseWho(doc, text) {
  const m = /^[@＠](\S+)\s+(.+)$/s.exec(String(text).trim());
  if (!m) return { title: String(text).trim() };
  const n = namesOf(doc), key = m[1];
  const who = key === n.a || key === "a" ? "a" : key === n.b || key === "b" ? "b" : ["一起", "both", "我们"].includes(key) ? "both" : null;
  return who ? { title: m[2].trim(), who } : { title: String(text).trim() };
}
