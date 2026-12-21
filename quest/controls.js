// Quest Touch controllers use the WebXR "xr-standard" layout. Read the pair
// together each frame so looking around never changes steering.
export function controls() {
  let previous = new Set(),
    armed = false;
  function release() {
    armed = false;
  }
  function read(sources) {
    let left, right;
    for (const { handedness, gamepad, hand } of sources) {
      if (hand || !gamepad || gamepad.mapping !== 'xr-standard') continue;
      if (handedness === 'left') left = gamepad;
      if (handedness === 'right') right = gamepad;
    }
    const paired = !!(left && right);
    const down = new Set();
    const edge = (name, on) => {
      if (on) down.add(name);
      return !!on && !previous.has(name);
    };
    const gas = right?.buttons[0]?.value || 0,
      brake = left?.buttons[0]?.value || 0;
    const x = left?.axes[2] || 0,
      y = right?.axes[3] || 0;
    const quiet =
      gas < 0.05 && brake < 0.05 && Math.abs(x) < 0.2 && Math.abs(y) < 0.35 && !right?.buttons[5]?.pressed;
    armed = paired && (armed || quiet);
    const actions = {
      paired,
      armed,
      pause: edge('X', left?.buttons[4]?.pressed),
      range: edge('Y', left?.buttons[5]?.pressed),
      select: edge('A', right?.buttons[4]?.pressed),
      centre: edge('stick', right?.buttons[3]?.pressed),
      move: Number(edge('down', y > 0.6)) - Number(edge('up', y < -0.6)),
      input: {
        drive: armed ? (gas > 0.05 ? gas : 0) - (brake > 0.05 ? brake : 0) : 0,
        axis: armed && Math.abs(x) > 0.12 ? (x - Math.sign(x) * 0.12) / 0.88 : 0,
        jack: armed && !!right.buttons[5]?.pressed,
        winchIn: armed && y < -0.5,
        winchOut: armed && y > 0.5,
      },
    };
    previous = down;
    return actions;
  }
  return { read, release };
}
