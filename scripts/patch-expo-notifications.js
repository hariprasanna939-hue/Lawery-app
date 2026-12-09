const fs = require('fs');
const path = require('path');

const targetFile = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-notifications',
  'build',
  'TopicSubscriptionModule.android.js'
);

if (fs.existsSync(targetFile)) {
  const content = fs.readFileSync(targetFile, 'utf8');
  if (content.includes("requireNativeModule('ExpoTopicSubscriptionModule')")) {
    const patched = content.replace(
      "import { requireNativeModule } from 'expo';\nexport default requireNativeModule('ExpoTopicSubscriptionModule');",
      "import { requireOptionalNativeModule } from 'expo';\nconst nativeModule = requireOptionalNativeModule('ExpoTopicSubscriptionModule');\nexport default nativeModule || {\n  addListener: () => {},\n  removeListeners: () => {},\n  subscribeToTopicAsync: async () => {},\n  unsubscribeFromTopicAsync: async () => {},\n};"
    );
    fs.writeFileSync(targetFile, patched, 'utf8');
    console.log('[patch-expo-notifications] Patched TopicSubscriptionModule.android.js for Expo Go compatibility.');
  }
}
