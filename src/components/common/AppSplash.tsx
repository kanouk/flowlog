import logoImage from '@/assets/logo.png';

interface AppSplashProps {
  fullScreenClassName?: string;
}

export function AppSplash({
  fullScreenClassName = 'min-h-screen bg-background',
}: AppSplashProps) {
  return (
    <div className={`${fullScreenClassName} flex items-center justify-center`}>
      <img src={logoImage} alt="FlowLog" decoding="async" className="h-10 w-10 animate-pulse-soft" />
    </div>
  );
}
