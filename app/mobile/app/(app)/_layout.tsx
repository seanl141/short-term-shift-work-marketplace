import { Fragment, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Stack, usePathname, useRouter } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { getUserRole } from "../../lib/profile";
import { isChatUnreadForUser, subscribeMyChats } from "../../lib/chat";
import { AppConfirmModal } from "../../components/AppConfirmModal";

export default function AppLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const [checking, setChecking] = useState(true);
  const [uid, setUid] = useState<string>("");
  const [chatPrompt, setChatPrompt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) {
        return;
      }

      if (!user) {
        setUid("");
        router.replace("/(auth)/login");
        setChecking(false);
        return;
      }

      setUid(user.uid);
      try {
        const role = await getUserRole(user.uid);
        if (!role) {
          router.replace("/(onboarding)/role");
        }
      } catch {
        router.replace("/(onboarding)/role");
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (!uid) return;

    let initial = true;
    let prevUnread = new Set<string>();

    return subscribeMyChats(uid, (items) => {
      const nextUnread = new Set<string>();
      const chatById = new Map<string, { data: any }>();
      for (const it of items) {
        chatById.set(it.id, { data: it.data });
        if (isChatUnreadForUser(it.data, uid)) nextUnread.add(it.id);
      }

      if (initial) {
        prevUnread = nextUnread;
        initial = false;
        return;
      }

      // Only notify for newly-unread chats.
      const added: string[] = [];
      for (const id of nextUnread) if (!prevUnread.has(id)) added.push(id);
      prevUnread = nextUnread;
      if (added.length === 0) return;

      // Avoid popups while user is already in that chat thread.
      const inChatThread = typeof pathname === "string" && pathname.includes("/messages/");
      const currentChatId = inChatThread ? pathname.split("/messages/")[1] : "";

      const firstId = added.find((id) => id && id !== currentChatId) ?? "";
      if (!firstId) return;

      const chat = chatById.get(firstId)?.data ?? null;
      const preview = typeof chat?.lastMessageText === "string" ? chat.lastMessageText : "New message";

      setChatPrompt(preview);
    });
  }, [pathname, router, uid]);

  if (checking) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#1D4ED8" />
      </View>
    );
  }

  return (
    <Fragment>
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="home"
        options={{ headerBackVisible: false, gestureEnabled: false }}
      />
      <Stack.Screen name="worker-profile" />
      <Stack.Screen name="business-profile" />
      <Stack.Screen name="earnings/index" />
      <Stack.Screen name="messages/index" />
      <Stack.Screen name="messages/[chatId]" />
      <Stack.Screen name="messages/new" />
    </Stack>

    <AppConfirmModal
      visible={chatPrompt !== null}
      title="New message"
      message={chatPrompt ?? ""}
      cancelLabel="Dismiss"
      confirmLabel="Open"
      onCancel={() => setChatPrompt(null)}
      onConfirm={() => {
        setChatPrompt(null);
        router.push("/(app)/messages");
      }}
    />
    </Fragment>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
