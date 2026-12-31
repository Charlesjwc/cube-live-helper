import { useRef } from 'react';
import { exportSolves, importFile } from '../../app/savedSolves';
import { useTimer } from '../../app/timerStore';

// Saving the solves to a file and reading them back, in the settings and on the History page.

export function ExportButton({ name }: { name: string }) {
  const none = useTimer((s) => s.solves.length === 0);
  return (
    <button disabled={none} onClick={exportSolves}>
      {name}
    </button>
  );
}

/** Opens the browser's file picker, through a hidden file input. */
export function ImportButton({ name }: { name: string }) {
  const idle = useTimer((s) => s.timer.type === 'idle');
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button disabled={!idle} onClick={() => input.current?.click()}>
        {name}
      </button>
      <input
        ref={input}
        type="file"
        accept=".json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared, so the same file can be picked again.
          e.target.value = '';
          if (file) void importFile(file);
        }}
      />
    </>
  );
}

/** What the last import did. */
export function ImportMessage() {
  const message = useTimer((s) => s.importMessage);
  if (!message) return null;
  return <p className={message.error ? 'error-line' : 'small'}>{message.text}</p>;
}
