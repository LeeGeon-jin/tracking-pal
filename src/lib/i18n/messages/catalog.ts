import type { AppLocale } from "../locales";
import type { MessageKey, Messages } from "./en";
import enJson from "./en.json";
import bg from "./bg.json";
import cs from "./cs.json";
import da from "./da.json";
import de from "./de.json";
import el from "./el.json";
import es from "./es.json";
import et from "./et.json";
import fi from "./fi.json";
import fil from "./fil.json";
import fr from "./fr.json";
import ga from "./ga.json";
import hr from "./hr.json";
import hu from "./hu.json";
import id from "./id.json";
import it from "./it.json";
import ja from "./ja.json";
import km from "./km.json";
import ko from "./ko.json";
import lt from "./lt.json";
import lv from "./lv.json";
import ms from "./ms.json";
import mt from "./mt.json";
import nl from "./nl.json";
import pl from "./pl.json";
import pt from "./pt.json";
import ro from "./ro.json";
import ru from "./ru.json";
import sk from "./sk.json";
import sl from "./sl.json";
import sv from "./sv.json";
import th from "./th.json";
import vi from "./vi.json";
import zh from "./zh.json";
import zhTW from "./zh-TW.json";

export const CATALOG: Record<AppLocale, Messages> = {
  en: enJson as Messages,
  bg: bg as Messages,
  cs: cs as Messages,
  da: da as Messages,
  de: de as Messages,
  el: el as Messages,
  es: es as Messages,
  et: et as Messages,
  fi: fi as Messages,
  fil: fil as Messages,
  fr: fr as Messages,
  ga: ga as Messages,
  hr: hr as Messages,
  hu: hu as Messages,
  id: id as Messages,
  it: it as Messages,
  ja: ja as Messages,
  km: km as Messages,
  ko: ko as Messages,
  lt: lt as Messages,
  lv: lv as Messages,
  ms: ms as Messages,
  mt: mt as Messages,
  nl: nl as Messages,
  pl: pl as Messages,
  pt: pt as Messages,
  ro: ro as Messages,
  ru: ru as Messages,
  sk: sk as Messages,
  sl: sl as Messages,
  sv: sv as Messages,
  th: th as Messages,
  vi: vi as Messages,
  zh: zh as Messages,
  "zh-TW": zhTW as Messages,
};

export function getMessages(locale: AppLocale): Messages {
  return CATALOG[locale] || CATALOG.en;
}

export function translate(
  locale: AppLocale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const table = getMessages(locale);
  let text = table[key] ?? CATALOG.en[key] ?? String(key);
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

export type { MessageKey, Messages };
