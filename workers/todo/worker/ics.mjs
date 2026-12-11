// One date as an iCalendar file, for "加到手机日历": on an iPhone, Safari opens it with an "Add to Calendar" sheet.
// Times on the board are wall-clock times in China (the two of them are in Xi'an), so the event carries TZID Asia/Shanghai,
// which has no daylight saving time. A date lasts two hours unless edited in the calendar afterwards, with an alert an hour
// before.
import { parseDue } from "../web/lib/due.js";

const pad = (n) => String(n).padStart(2, "0");
const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const local = (y, mo, d, hh, mm) => {
  const t = new Date(Date.UTC(y, mo - 1, d, hh, mm)); // wall-clock arithmetic only
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`;
};
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

// The end the two of them gave, or two hours after the start
const endOf = (item, p) => {
  const e = item.ask?.end && parseDue(item.ask.end);
  return e && e.hh != null ? local(e.y, e.mo, e.d, e.hh, e.mm) : local(p.y, p.mo, p.d, p.hh + 2, p.mm);
};

/** The .ics text for an item with a date and time, or null if it has no time */
export function icsFor(item, names) {
  const p = parseDue(item.due);
  if (!p || p.hh == null) return null;
  const from = names[item.ask?.from] ?? "";
  const desc = [item.note, from && `${from} 发起`, "来自 ToDo"].filter(Boolean).join("\n");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//couple-todo//ZH", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE", "TZID:Asia/Shanghai", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0800", "TZOFFSETTO:+0800", "TZNAME:CST", "END:STANDARD", "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${item.id}@couple-todo`,
    `DTSTAMP:${stamp()}`,
    `DTSTART;TZID=Asia/Shanghai:${local(p.y, p.mo, p.d, p.hh, p.mm)}`,
    `DTEND;TZID=Asia/Shanghai:${endOf(item, p)}`,
    `SUMMARY:${esc(item.title)}`,
    ...(item.ask?.place ? [`LOCATION:${esc(item.ask.place)}`] : []),
    `DESCRIPTION:${esc(desc)}`,
    "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", `DESCRIPTION:${esc(item.title)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
