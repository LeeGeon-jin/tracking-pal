import type { Cadence, DisplayZone, FieldType } from "@/lib/types";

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

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "sleep",
    name: "睡眠质量",
    description: "多段睡眠起止时间、总时长与质量评分",
    icon: "😴",
    color: "#5E5CE6",
    cadence: "daily",
    displayZone: "timeline",
    fieldType: "time_blocks",
    fieldSchema: {
      unit: "分钟",
      qualityMax: 5,
      allowMultiple: true,
      label: "睡眠段",
    },
    defaultTime: null,
    isRecurring: false,
  },
  {
    id: "allergy",
    name: "过敏状况",
    description: "症状程度、诱因标签与备注",
    icon: "🤧",
    color: "#FF9F0A",
    cadence: "daily",
    displayZone: "all_day",
    fieldType: "rating",
    fieldSchema: {
      max: 5,
      labels: ["无", "轻微", "中等", "明显", "严重"],
      presetTags: ["鼻塞", "打喷嚏", "眼睛痒", "皮疹", "其他"],
    },
    defaultTime: null,
    isRecurring: false,
  },
  {
    id: "mental",
    name: "精神状态",
    description: "精力、情绪、专注度复合评分",
    icon: "🧠",
    color: "#30D158",
    cadence: "daily",
    displayZone: "all_day",
    fieldType: "composite",
    fieldSchema: {
      fields: [
        { key: "energy", label: "精力", type: "rating", max: 5 },
        { key: "mood", label: "情绪", type: "rating", max: 5 },
        { key: "focus", label: "专注", type: "rating", max: 5 },
      ],
    },
    defaultTime: null,
    isRecurring: false,
  },
  {
    id: "expense",
    name: "日常开销",
    description: "金额、分类标签与备注",
    icon: "💰",
    color: "#FF453A",
    cadence: "daily",
    displayZone: "all_day",
    fieldType: "number",
    fieldSchema: {
      unit: "AUD",
      presetTags: ["餐饮", "交通", "日用品", "娱乐", "其他"],
      allowDecimals: true,
    },
    defaultTime: null,
    isRecurring: false,
  },
  {
    id: "medication",
    name: "定时打卡（服药）",
    description: "时间轴勾选打卡，可标记重复",
    icon: "💊",
    color: "#0A84FF",
    cadence: "daily",
    displayZone: "timeline",
    fieldType: "boolean_check",
    fieldSchema: {
      label: "已完成",
    },
    defaultTime: "21:00",
    isRecurring: true,
  },
];
