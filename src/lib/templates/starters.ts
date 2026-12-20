import type { Cadence, DisplayZone, FieldType } from "@/lib/types";
import type { AppLocale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/messages/catalog";

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  cadence: Cadence;
  displayZone: DisplayZone;
  fieldType: FieldType;
  fieldSchema: Record<string, unknown>;
  defaultTime: string | null;
  isRecurring: boolean;
}

export function getStarterTemplates(locale: AppLocale): StarterTemplate[] {
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  return [
    {
      id: "sleep",
      name: t("tpl_sleep_name"),
      description: t("tpl_sleep_desc"),
      icon: "😴",
      color: "#5E5CE6",
      cadence: "daily",
      displayZone: "timeline",
      fieldType: "time_blocks",
      fieldSchema: {
        unit: t("tpl_sleep_unit"),
        qualityMax: 5,
        allowMultiple: true,
        label: t("tpl_sleep_label"),
        sourceTemplate: "sleep",
      },
      defaultTime: null,
      isRecurring: false,
    },
    {
      id: "allergy",
      name: t("tpl_allergy_name"),
      description: t("tpl_allergy_desc"),
      icon: "🤧",
      color: "#FF9F0A",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "rating",
      fieldSchema: {
        max: 5,
        labels: [
          t("tpl_allergy_none"),
          t("tpl_allergy_mild"),
          t("tpl_allergy_moderate"),
          t("tpl_allergy_noticeable"),
          t("tpl_allergy_severe"),
        ],
        presetTags: [
          t("tpl_allergy_tag_nose"),
          t("tpl_allergy_tag_sneeze"),
          t("tpl_allergy_tag_eyes"),
          t("tpl_allergy_tag_rash"),
          t("tpl_allergy_tag_other"),
        ],
        sourceTemplate: "allergy",
      },
      defaultTime: null,
      isRecurring: false,
    },
    {
      id: "mental",
      name: t("tpl_mental_name"),
      description: t("tpl_mental_desc"),
      icon: "🧠",
      color: "#30D158",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "composite",
      fieldSchema: {
        fields: [
          { key: "energy", label: t("tpl_mental_energy"), type: "rating", max: 5 },
          { key: "mood", label: t("tpl_mental_mood"), type: "rating", max: 5 },
          { key: "focus", label: t("tpl_mental_focus"), type: "rating", max: 5 },
        ],
        sourceTemplate: "mental",
      },
      defaultTime: null,
      isRecurring: false,
    },
    {
      id: "expense",
      name: t("tpl_expense_name"),
      description: t("tpl_expense_desc"),
      icon: "💰",
      color: "#FF453A",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "number",
      fieldSchema: {
        unit: "AUD",
        presetTags: [
          t("tpl_expense_food"),
          t("tpl_expense_transit"),
          t("tpl_expense_goods"),
          t("tpl_expense_fun"),
          t("tpl_expense_other"),
        ],
        allowDecimals: true,
        sourceTemplate: "expense",
      },
      defaultTime: null,
      isRecurring: false,
    },
    {
      id: "exercise",
      name: t("tpl_exercise_name"),
      description: t("tpl_exercise_desc"),
      icon: "🏃",
      color: "#64D2FF",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "number",
      fieldSchema: {
        unit: t("tpl_exercise_unit"),
        allowDecimals: false,
        sourceTemplate: "exercise",
      },
      defaultTime: null,
      isRecurring: false,
    },
  ];
}

/** Removed starter template id — used to clean up untouched seeded copies. */
export const REMOVED_STARTER_TEMPLATE_IDS = ["medication"] as const;

/** @deprecated use getStarterTemplates(locale) */
export const STARTER_TEMPLATES = getStarterTemplates("zh");
