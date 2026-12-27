import { GoogleOAuthProvider } from "@react-oauth/google";
import type { ReactNode } from "react";

const CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID || "855678728689-s70vh2t24a6c7m48506416qcqt9htgfc.apps.googleusercontent.com";

/** Loads Google's sign-in script, so only the pages with a Google button pay for it. */
export function GoogleSignIn({ children }: { children: ReactNode }) {
  return <GoogleOAuthProvider clientId={CLIENT_ID}>{children}</GoogleOAuthProvider>;
}
