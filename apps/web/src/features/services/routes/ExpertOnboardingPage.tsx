import { redirect } from 'react-router';

export function loader({ request }: { request: Request }) {
  const { searchParams } = new URL(request.url);
  searchParams.set('category', 'expert_advisory');
  return redirect(`/services/become-a-provider?${searchParams}`);
}

export default function ExpertOnboardingPage() {
  return null;
}
