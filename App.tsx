import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { enableScreens } from "react-native-screens";
import { QueueProvider } from "./src/state/QueueContext";
import type { RootStackParamList } from "./src/navigation/types";
import { ClaimDetailsScreen } from "./src/screens/ClaimDetailsScreen";
import { ClaimsScreen } from "./src/screens/ClaimsScreen";
import { QueueScreen } from "./src/screens/QueueScreen";
import { RunScreen } from "./src/screens/RunScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { WebViewRunnerScreen } from "./src/screens/WebViewRunnerScreen";

enableScreens();

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <QueueProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <Stack.Navigator
          initialRouteName="Claims"
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "#F5F0E8" },
          }}
        >
          <Stack.Screen name="Claims" component={ClaimsScreen} />
          <Stack.Screen name="ClaimDetails" component={ClaimDetailsScreen} options={{ presentation: "modal" }} />
          <Stack.Screen name="Queue" component={QueueScreen} />
          <Stack.Screen name="Run" component={RunScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="WebViewRunner" component={WebViewRunnerScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </QueueProvider>
  );
}
