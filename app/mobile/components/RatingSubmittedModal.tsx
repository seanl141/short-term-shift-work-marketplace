import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { AppNoticeModal, appNoticeModalStyles } from "./AppNoticeModal";

type Props = {
  visible: boolean;
  onDismiss: () => void;
};

/** After worker or business submits a rating — AppNoticeModal, not system Alert. */
export function RatingSubmittedModal({ visible, onDismiss }: Props) {
  return (
    <AppNoticeModal visible={visible} onDismiss={onDismiss}>
      <View style={appNoticeModalStyles.iconWrapSuccess}>
        <Ionicons name="star" size={30} color="#16A34A" />
      </View>
      <Text style={appNoticeModalStyles.title}>Thanks</Text>
      <Text
        style={[
          appNoticeModalStyles.body,
          appNoticeModalStyles.bodySpacingBeforeBtn,
        ]}
      >
        Your rating has been submitted.
      </Text>
    </AppNoticeModal>
  );
}
