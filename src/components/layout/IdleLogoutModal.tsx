import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

// No close button and no onOpenChange - the only way out is to log in again.
export function IdleLogoutModal() {
  const navigate = useNavigate();
  const acknowledgeIdle = useAuthStore((s) => s.acknowledgeIdle);

  return (
    <Dialog open>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>You've been logged out</DialogTitle>
          <DialogDescription>
            You were inactive for 10 minutes, so we logged you out to keep your account safe. Log in again to continue.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            onClick={() => {
              navigate('/login', { replace: true });
              acknowledgeIdle();
            }}
          >
            Login
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
