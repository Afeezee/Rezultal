import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      {/* New accounts go straight to onboarding, which assigns the default
          student role and routes them onward. */}
      <SignUp fallbackRedirectUrl="/onboarding" />
    </main>
  );
}
