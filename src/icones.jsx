// Icones de les pestanyes i dels perfils (Phosphor, estil «duotone»: dos tons de color)
import {
  Certificate, CalendarCheck, BellRinging, UsersThree, IdentificationBadge, CallBell, ClockCounterClockwise,
  CalendarBlank, ClipboardText, BookOpenText, ChatsCircle, ChartBar, Barbell, Database as DatabaseP,
  PersonSimpleSwim, Lifebuoy, Key, SignOut, ListChecks, DotsThreeCircle, NotePencil, GearSix, ScanSmiley, ShieldStar,
} from "@phosphor-icons/react";

export const TAB_ICON = {
  notes: Certificate, asis: CalendarCheck, avis: BellRinging, alum: UsersThree, usu: IdentificationBadge,
  recep: CallBell, hist: ClockCounterClockwise, cal: CalendarBlank, aval: ClipboardText, meto: BookOpenText,
  msg: ChatsCircle, segu: ListChecks, taul: ChartBar, ruti: Barbell, dades: DatabaseP,
};
export const ROLE_ICON = { monitor: PersonSimpleSwim, coord_nat: Lifebuoy, coord_gen: ChartBar, recepcio: CallBell, control: ShieldStar };
export { Key as IconKey, SignOut as IconSignOut, DotsThreeCircle as IconMes, NotePencil as IconNota, GearSix as IconAjustos, ScanSmiley as IconCara };

// Color estable per a cada nom (per als avatars amb inicials)
const HUES = [172, 188, 200, 158, 214, 28, 340, 262];
export function colorNom(nom = "") {
  let h = 0; for (const ch of nom) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = HUES[h % HUES.length];
  return { bg: `hsl(${hue} 55% 92%)`, fg: `hsl(${hue} 55% 28%)`, ring: `hsl(${hue} 50% 78%)` };
}
export function inicials(nom = "") {
  const p = nom.trim().split(/\s+/).filter(Boolean);
  return ((p[0] || "")[0] || "").toUpperCase() + ((p[1] || "")[0] || "").toUpperCase();
}
export function Avatar({ nom, size = 42, radius = 12 }) {
  const c = colorNom(nom);
  return <div style={{ width: size, height: size, borderRadius: radius, background: c.bg, color: c.fg, display: "grid", placeItems: "center", fontFamily: "var(--ui)", fontWeight: 700, fontSize: size * 0.36, flexShrink: 0, boxShadow: `inset 0 0 0 1px ${c.ring}` }}>{inicials(nom) || "?"}</div>;
}
