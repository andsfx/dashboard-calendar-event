import { Button } from '../shadcn/button';

interface Props {
  message: string;
  onRetry?: () => void;
}

export function CommunityScheduleError({ message, onRetry }: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <p role="alert" className="text-base leading-6 text-[var(--wf-ink)]">{message}</p>
      {onRetry && (
        <Button
          type="button"
          variant="outline"
          onClick={onRetry}
          className="ui-focus-ring h-auto! min-h-11 cursor-pointer rounded-full border-[var(--wf-rule-control)]! bg-transparent! px-5 text-[var(--wf-ink)]! hover:bg-[var(--wf-board-2)]! focus-visible:ring-0"
        >
          Coba lagi
        </Button>
      )}
    </div>
  );
}
