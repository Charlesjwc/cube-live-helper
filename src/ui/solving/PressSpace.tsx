/** What to do when the cube is solved and the timer still runs. */
export function PressSpace() {
  return (
    <div className="step-block press-space" role="status">
      <div>To stop the timer</div>
      <strong>Press space</strong>
    </div>
  );
}
