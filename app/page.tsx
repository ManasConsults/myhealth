import { LoginForm } from "@/components/LoginForm";
import { googleEnabled } from "@/auth";

export default function Home() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-linear-to-br from-background to-muted/30 p-4">
      <LoginForm googleEnabled={googleEnabled} />
    </div>
  );
}
