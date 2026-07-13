import { SignIn } from "@clerk/nextjs";
import { Logo } from "@/components/Logo";

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <div className="animate-fade-in-up">
        <Logo className="text-lg" />
      </div>
      <div className="animate-fade-in-up" style={{ animationDelay: "0.08s" }}>
        {/* /dashboard bounces each user to their role's home (or onboarding). */}
        <SignIn fallbackRedirectUrl="/dashboard" />
      </div>
    </main>
  );
}
