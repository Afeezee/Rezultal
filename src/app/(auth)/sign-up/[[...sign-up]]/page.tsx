import { SignUp } from "@clerk/nextjs";
import { Logo } from "@/components/Logo";

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <div className="animate-fade-in-up">
        <Logo className="text-lg" />
      </div>
      <div className="animate-fade-in-up" style={{ animationDelay: "0.08s" }}>
        {/* New accounts go straight to onboarding, which assigns the default
            student role and routes them onward. */}
        <SignUp fallbackRedirectUrl="/onboarding" />
      </div>
    </main>
  );
}
