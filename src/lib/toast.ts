export interface ToastMessage {
  id: number;
  tone: "success" | "error";
  title: string;
  description?: string;
}

let messages: ToastMessage[] = [];
let sequence = 0;
const listeners = new Set<() => void>();

function set(next: ToastMessage[]) {
  messages = next;
  listeners.forEach((listener) => listener());
}

const push = (tone: ToastMessage["tone"], title: string, description?: string) =>
  set([...messages.slice(-2), { id: ++sequence, tone, title, description }]);

export const toast = {
  success: (title: string, description?: string) => push("success", title, description),
  error: (title: string, description?: string) => push("error", title, description),
  dismiss: (id: number) => set(messages.filter((message) => message.id !== id)),
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot: () => messages,
};
