import { Ionicons } from "@expo/vector-icons";
import { ScrollView, Text, View } from "react-native";
import {
  APP_NOTICE_BLUE,
  AppNoticeModal,
  appNoticeModalStyles,
} from "./AppNoticeModal";

export type TextNoticeTone = "error" | "warning" | "info" | "success" | "muted";

type Props = {
  visible: boolean;
  onDismiss: () => void;
  title: string;
  message: string;
  tone?: TextNoticeTone;
  primaryLabel?: string;
  /** Use for long copy (e.g. troubleshooting). */
  scrollable?: boolean;
  dismissOnBackdropPress?: boolean;
};

const TONE = {
  success: {
    wrap: appNoticeModalStyles.iconWrapSuccess,
    name: "checkmark-circle" as const,
    color: "#16A34A",
    size: 32 as const,
  },
  error: {
    wrap: appNoticeModalStyles.iconWrapLimit,
    name: "alert-circle-outline" as const,
    color: "#B45309",
    size: 30 as const,
  },
  warning: {
    wrap: appNoticeModalStyles.iconWrapLimit,
    name: "alert-circle-outline" as const,
    color: "#B45309",
    size: 30 as const,
  },
  info: {
    wrap: appNoticeModalStyles.iconWrap,
    name: "information-circle-outline" as const,
    color: APP_NOTICE_BLUE,
    size: 28 as const,
  },
  muted: {
    wrap: appNoticeModalStyles.iconWrapMuted,
    name: "information-circle-outline" as const,
    color: "#475569",
    size: 28 as const,
  },
};

/** Single-action copy of system Alert — matches AppNoticeModal styling. */
export function AppTextNoticeModal({
  visible,
  onDismiss,
  title,
  message,
  tone = "error",
  primaryLabel = "Got it",
  scrollable = false,
  dismissOnBackdropPress = true,
}: Props) {
  const cfg = TONE[tone];
  return (
    <AppNoticeModal
      visible={visible}
      onDismiss={onDismiss}
      primaryLabel={primaryLabel}
      dismissOnBackdropPress={dismissOnBackdropPress}
    >
      <View style={cfg.wrap}>
        <Ionicons name={cfg.name} size={cfg.size} color={cfg.color} />
      </View>
      <Text style={appNoticeModalStyles.title}>{title}</Text>
      {scrollable ? (
        <ScrollView
          style={{ alignSelf: "stretch", maxHeight: 320, marginBottom: 16 }}
          contentContainerStyle={{ paddingHorizontal: 4, paddingBottom: 8 }}
          nestedScrollEnabled
          showsVerticalScrollIndicator
        >
          <Text
            style={[
              appNoticeModalStyles.body,
              { textAlign: "left", marginBottom: 0 },
            ]}
          >
            {message}
          </Text>
        </ScrollView>
      ) : (
        <Text
          style={[
            appNoticeModalStyles.body,
            appNoticeModalStyles.bodySpacingBeforeBtn,
          ]}
        >
          {message}
        </Text>
      )}
    </AppNoticeModal>
  );
}
