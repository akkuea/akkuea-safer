import type { ReadStream } from 'node:tty';

/** Asks for something secret in a terminal, and shows nothing of what is typed or pasted. */
export function askSecret(
  question: string,
  input: Pick<ReadStream, 'isTTY' | 'setRawMode' | 'on' | 'off' | 'resume' | 'pause'>,
  show: (text: string) => void,
): Promise<string> {
  return new Promise((done, fail) => {
    let typed = '';
    const finish = (end: () => void) => {
      input.off('data', read);
      input.setRawMode(false);
      input.pause();
      show('\n');
      end();
    };
    const read = (chunk: Uint8Array | string) => {
      for (const key of chunk.toString()) {
        if (key === '\r' || key === '\n') {
          finish(() => {
            done(typed.trim());
          });
          return;
        }
        // Control and C, or control and D: in this mode the terminal leaves them to us.
        if (key === '\u0003' || key === '\u0004') {
          finish(() => {
            fail(new Error('stopped'));
          });
          return;
        }
        typed = key === '\u007f' || key === '\b' ? typed.slice(0, -1) : typed + key;
      }
    };
    show(question);
    input.setRawMode(true);
    input.on('data', read);
    input.resume();
  });
}
