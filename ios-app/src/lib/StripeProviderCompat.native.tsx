import type { ReactElement } from "react";
import { ENABLE_STRIPE } from "./featureFlags";

type Props = {
  publishableKey: string;
  children: ReactElement | ReactElement[];
};

let StripeProviderNative: ((props: Props) => ReactElement) | null = null;

if (ENABLE_STRIPE) {
  try {
    StripeProviderNative = require("@stripe/stripe-react-native").StripeProvider;
  } catch (error) {
    if (__DEV__) {
      console.warn("[Oyster] StripeProvider unavailable. Running with Stripe disabled.");
    }
  }
}

export function StripeProviderCompat({ publishableKey, children }: Props) {
  if (!ENABLE_STRIPE || !StripeProviderNative) {
    return <>{children}</>;
  }

  return <StripeProviderNative publishableKey={publishableKey}>{children}</StripeProviderNative>;
}
