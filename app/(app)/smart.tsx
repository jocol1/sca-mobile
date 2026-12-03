import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PeopleDesktop } from "../../components/PeopleDesktop";
import { PeopleList } from "../../components/PeopleList";
import { useScaLayout } from "../../lib/layout";
import { color } from "../../lib/theme";

export default function PeopleScreen() {
  const { tablet } = useScaLayout();
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {tablet ? <PeopleDesktop /> : <PeopleList />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
});
