import { CheckIcon } from './Icons.jsx';

export default function Toast({ message, show }) {
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        data-show={show && message ? 'true' : 'false'}
        className="toast flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm text-white"
      >
        <CheckIcon className="text-emerald-300" />
        {message}
      </div>
    </div>
  );
}
