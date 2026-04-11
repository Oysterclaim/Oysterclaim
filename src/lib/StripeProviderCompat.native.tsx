import type { ReactElement } from "react";

type Props = {
  publishableKey: string;
  children: ReactElement;
};

export function StripeProviderCompat({ children }: Props) {
  return children;
}
