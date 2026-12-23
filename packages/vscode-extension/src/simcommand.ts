import type { SimLink } from './simlink.ts';

/** Befehle der Oberfläche, die unverändert an den Simulator gehen. Gemeinsam für VS Code (extension.ts) und Web-Version (packages/web).
 *  Liefert false, wenn sich die Umgebung selbst um den Befehl kümmern muss (Programm laden, Sprache, Versuchsaufbau …). */
export function simCommand(sim: SimLink, m: { cmd: string; value?: any }): boolean {
  switch (m.cmd) {
    case 'debug': sim.setDebug(!!m.value); break;
    case 'step': sim.step(); break;
    case 'stepOver': sim.stepOver(); break;
    case 'pstep': sim.pipelineStep(Math.max(1, Math.min(1000, Number(m.value) || 1)), false); break;
    case 'pinstr': sim.pipelineStep(1, true); break;
    case 'pmode': sim.pipelineMode(m.value === 'none' || m.value === 'stall' ? m.value : 'forward'); break;
    case 'pview': sim.pipelineView(!!m.value); break;
    case 'prefill': sim.pipelineRefill(); break;
    case 'mview': sim.memoryView(m.value === null || m.value === undefined ? null : Number(m.value) >>> 0); break;
    case 'sview': sim.stackView(!!m.value); break;
    case 'bounce': sim.setBounce(Array.isArray(m.value?.pins) ? m.value.pins.slice(0, 16).map(String) : [], Number(m.value?.ms) || 0); break;
    case 'inputs': sim.setInputs(m.value && typeof m.value === 'object' ? m.value : {}); break;
    case 'consolein':
      if (Array.isArray(m.value?.bytes)) {
        sim.consoleInput(m.value.usart === 1 ? 1 : 2, m.value.bytes.slice(0, 256).map((b: unknown) => Number(b) & 0xff));
      }
      break;
    case 'tview': sim.timingView(!!m.value); break;
    case 'tmview': sim.timerView(!!m.value); break;
    case 'sceneCmd':
      if (m.value === 'trainNow' || m.value === 'resetScore' || m.value === 'nextStep' || m.value === 'swapBox' || m.value === 'moduleOff' || m.value === 'moduleOn') sim.sceneCmd(m.value);
      break;
    case 'sceneParam':
      if (typeof m.value?.name === 'string' && Number.isFinite(Number(m.value?.value))) sim.sceneParam(m.value.name.slice(0, 16), Number(m.value.value));
      break;
    case 'bp': sim.toggleBreakpoint(Number(m.value)); break;
    case 'listing': sim.requestListing(m.value === null || m.value === undefined ? null : Number(m.value)); break;
    case 'pause': sim.pause(); break;
    default: return false;
  }
  return true;
}
