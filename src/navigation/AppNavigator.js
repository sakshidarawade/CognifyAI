import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import SplashScreen from '../screens/SplashScreen';
import WelcomeScreen from '../screens/WelcomeScreen';
import SignupScreen from '../screens/SignupScreen';
import LoginScreen from '../screens/LoginScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
import ChatScreen from '../screens/ChatScreen';
import NotesScreen from '../screens/tools/NotesScreen';
import SummaryScreen from '../screens/tools/SummaryScreen';
import FlashcardScreen from '../screens/tools/FlashcardScreen';
import QuizScreen from '../screens/tools/QuizScreen';
import ResultScreen from '../screens/tools/ResultScreen';
import FillBlanksScreen from '../screens/tools/FillBlanksScreen';
import WebScreen from '../screens/tools/WebScreen';
import SmartViewerScreen from '../screens/SmartViewerScreen';
import InterviewPrepScreen from '../explores/InterviewPrepScreen';
import SkillRoadmapScreen from '../explores/SkillRoadmapScreen';
import DailyChallengeScreen from '../explores/DailyChallengeScreen';
import LearnFromNewsScreen from '../explores/LearnFromNewsScreen';
import BrainTeaserScreen from '../explores/BrainTeaserScreen';
import NewsWebViewScreen from '../explores/NewsWebViewScreen';
import TopicOfDayScreen from '../explores/TopicOfDayScreen';
import AIUserChatScreen from '../screens/AIUserChatScreen';
import Settings from '../components/Settings/Settings';
import AccountTab from '../components/Settings/AccountTab';
import HistoryScreen from '../screens/HistoryScreen';
import HistoryListScreen from '../screens/HistoryListScreen';
import HistoryDetailScreen from '../screens/HistoryDetailScreen';
import ProgressScreen from '../screens/ProgressScreen';

const Stack = createNativeStackNavigator();

export const navigationRef = React.createRef();

const linking = {
  prefixes: ['cognifyai://'],
  config: {
    screens: {
      ResetPassword: 'reset-password',
       Login: 'login',
       Signup: 'signup',
       Dashboard: 'dashboard',
       Chat: 'chat',
       SmartViewer: 'view',
    },
  },
};

export default function AppNavigator() {
  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
    >
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Screen
          name="Splash"
          component={SplashScreen}
        />

        <Stack.Screen
          name="Welcome"
          component={WelcomeScreen}
        />

        <Stack.Screen
          name="Signup"
          component={SignupScreen}
        />

        <Stack.Screen
          name="Login"
          component={LoginScreen}
        />

        <Stack.Screen
          name="ForgotPassword"
          component={ForgotPasswordScreen}
        />

        <Stack.Screen
          name="ResetPassword"
          component={ResetPasswordScreen}
        />



        <Stack.Screen
          name="Chat"
          component={ChatScreen}
        />

        <Stack.Screen
          name="SmartViewer"
          component={SmartViewerScreen}
        />

        <Stack.Screen
          name="NotesScreen"
          component={NotesScreen}
        />

        <Stack.Screen
          name="Summary"
          component={SummaryScreen}
        />

        <Stack.Screen
          name="Flashcards"
          component={FlashcardScreen}
        />

        <Stack.Screen
          name="Quiz"
          component={QuizScreen}
        />

        <Stack.Screen
          name="ResultScreen"
          component={ResultScreen}

        />

        <Stack.Screen
          name="FillBlanks"
          component={FillBlanksScreen}
        />

        <Stack.Screen
          name="WebSources"
          component={WebScreen}
        />

        <Stack.Screen
          name="InterviewPrep"
          component={InterviewPrepScreen}
        />

        <Stack.Screen
            name="SkillRoadmap"
            component={SkillRoadmapScreen}
            options={{ headerShown: false }}
          />

        <Stack.Screen
           name="DailyChallenge"
           component={DailyChallengeScreen}
        />

        <Stack.Screen
          name='LearnFromNews'
          component={LearnFromNewsScreen}
        />

        <Stack.Screen
          name='BrainTeaser'
          component={BrainTeaserScreen}
        />

        <Stack.Screen
          name="NewsWebView"
          component={NewsWebViewScreen}
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name='TopicOfTheDay'
          component={TopicOfDayScreen}
        />

        <Stack.Screen name="AIUserChatScreen" component={AIUserChatScreen} />

        <Stack.Screen name="Settings" component={Settings} />

        <Stack.Screen name="AccountTab">
          {(props) => <AccountTab {...props} standalone={true} />}
        </Stack.Screen>

        <Stack.Screen
          name="HistoryScreen"
          component={HistoryScreen}
        />

        <Stack.Screen
          name="HistoryListScreen"
          component={HistoryListScreen}
        />

        <Stack.Screen
          name="HistoryDetailScreen"
          component={HistoryDetailScreen}
        />

        <Stack.Screen name="Progress" component={ProgressScreen} />

      </Stack.Navigator>
    </NavigationContainer>
  );
}