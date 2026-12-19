import enJson from "./en.json";

export const en = enJson;

export type MessageKey = keyof typeof enJson;
export type Messages = Record<MessageKey, string>;
