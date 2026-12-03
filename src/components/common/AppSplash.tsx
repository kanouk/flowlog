import { Logo } from '@/components/common/Logo';

interface AppSplashProps {
  fullScreenClassName?: string;
}

export function AppSplash({
  fullScreenClassName = 'min-h-screen bg-background',
}: AppSplashProps) {
  return (
    <div className={`${fullScreenClassName} flex items-center justify-center`}>
      <Logo className="h-10 w-10 animate-pulse-soft" title="FlowLog" />
    </div>
  );
}
