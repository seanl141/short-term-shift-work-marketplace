import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { AppNoticeModal, appNoticeModalStyles } from "./AppNoticeModal";

type Props = {
  visible: boolean;
  variant: "accepted" | "rejected";
  message: string;
  onDismiss: () => void;
};

/** Business accepted or rejected an applicant — AppNoticeModal, not system Alert. */
export function ApplicationOutcomeModal({
  visible,
  variant,
  message,
  onDismiss,
}: Props) {
  const accepted = variant === "accepted";
  return (
    <AppNoticeModal visible={visible} onDismiss={onDismiss}>
      {accepted ? (
        <View style={appNoticeModalStyles.iconWrapSuccess}>
          <Ionicons name="checkmark-circle" size={32} color="#16A34A" />
        </View>
      ) : (
        <View style={appNoticeModalStyles.iconWrapMuted}>
          <Ionicons name="person-remove-outline" size={28} color="#475569" />
        </View>
      )}
      <Text style={appNoticeModalStyles.title}>
        {accepted ? "Accepted" : "Rejected"}
      </Text>
      <Text
        style={[
          appNoticeModalStyles.body,
          appNoticeModalStyles.bodySpacingBeforeBtn,
        ]}
      >
        {message}
      </Text>
    </AppNoticeModal>
  );
}
