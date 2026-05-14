import { isSupabaseConfigured, supabase } from "./supabase";

export type AndroidNotificationSignal = {
  notificationId?: string;
  packageName?: string;
  appName?: string;
  title?: string;
  text?: string;
  postedAt?: string;
};

type SendNotificationSignalsArgs = {
  notifications: AndroidNotificationSignal[];
  trigger?: string;
  deviceId?: string;
};

export type SendNotificationSignalsResult =
  | { ok: true; data: Record<string, unknown> | null }
  | { ok: false; skipped: true; reason: "empty_batch" | "missing_user" }
  | { ok: false; skipped?: false; error: string };

function sanitize(input: AndroidNotificationSignal): AndroidNotificationSignal {
  return {
    notificationId: String(input.notificationId ?? "").trim() || undefined,
    packageName: String(input.packageName ?? "").trim() || undefined,
    appName: String(input.appName ?? "").trim() || undefined,
    title: String(input.title ?? "").trim() || undefined,
    text: String(input.text ?? "").trim() || undefined,
    postedAt: String(input.postedAt ?? "").trim() || undefined,
  };
}

export async function sendAndroidNotificationSignals(
  args: SendNotificationSignalsArgs,
): Promise<SendNotificationSignalsResult> {
  const notifications = args.notifications.map(sanitize).filter((item) => item.title || item.text || item.packageName);
  if (notifications.length === 0) return { ok: false, skipped: true, reason: "empty_batch" };
  if (!isSupabaseConfigured) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = session?.user?.id ?? "";
  if (!userId) return { ok: false, skipped: true, reason: "missing_user" };

  const { data, error } = await supabase.functions.invoke("android-notification-signal", {
    body: {
      userId,
      notifications,
      trigger: args.trigger ?? "listener_v1",
      deviceId: args.deviceId ?? null,
    },
  });

  if (error) return { ok: false, error: error.message || "notification signal ingest failed" };
  return { ok: true, data: (data as Record<string, unknown> | null) ?? null };
}

