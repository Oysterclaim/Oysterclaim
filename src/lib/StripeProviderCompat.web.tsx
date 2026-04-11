import type { ReactElement } from "react";

type Props = {
  publishableKey: string;
  children: ReactElement | ReactElement[];
};

export function StripeProviderCompat({ children }: Props) {
  return <>{children}</>;
}
