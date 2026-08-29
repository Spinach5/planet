import { useTheme } from "@/hooks/use-theme";
import {
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

export interface DetailItem {
  label: string;
  value: string;
  color?: string;
}

export default function DetailModal({
  visible,
  title,
  items,
  children,
  onClose,
}: {
  visible: boolean;
  title: string;
  items?: DetailItem[];
  children?: React.ReactNode;
  onClose: () => void;
}) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} />
        <View style={[styles.content, { backgroundColor: theme.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          </View>
          <ScrollView style={styles.body}>
            {items
              ? items.map((d) => (
                  <View key={d.label} style={styles.row}>
                    <Text
                      style={[styles.label, { color: theme.textSecondary }]}
                    >
                      {d.label}
                    </Text>
                    <Text
                      style={[styles.value, { color: d.color ?? theme.text }]}
                    >
                      {d.value}
                    </Text>
                  </View>
                ))
              : null}
            {children}
          </ScrollView>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeText}>关闭</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  content: {
    borderRadius: 16,
    overflow: "hidden",
    maxHeight: "80%",
    width: "100%",
  },
  header: {
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.2)",
  },
  title: {
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
  },
  body: {
    maxHeight: 300,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.15)",
  },
  label: {
    fontSize: 14,
    width: 80,
    flexShrink: 0,
  },
  value: {
    fontSize: 14,
    flex: 1,
    textAlign: "right",
  },
  closeBtn: {
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#47a5fd",
  },
  closeText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
