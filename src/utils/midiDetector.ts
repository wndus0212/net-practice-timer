export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer?: string;
  state: string;
  isVirtual?: boolean; // loopMIDI, loopBe, IAC, virtualMIDI
}

export class MidiEngine {
  private midiAccess: any = null;
  private onActivityCallback?: (note: number, velocity: number) => void;
  private onDevicesChangedCallback?: (devices: MidiDeviceInfo[]) => void;
  private selectedDeviceId: string = 'all';
  private isListening: boolean = true;

  async init(
    onActivity?: (note: number, velocity: number) => void,
    onDevicesChanged?: (devices: MidiDeviceInfo[]) => void
  ): Promise<boolean> {
    if (onActivity) this.onActivityCallback = onActivity;
    if (onDevicesChanged) this.onDevicesChangedCallback = onDevicesChanged;

    if (!('requestMIDIAccess' in navigator)) {
      console.warn("Web MIDI API is not supported in this environment.");
      return false;
    }

    try {
      // Non-sysex request for better multi-client sharing support
      this.midiAccess = await (navigator as any).requestMIDIAccess({ sysex: false, software: true });
      this.setupInputs();

      if (this.midiAccess) {
        this.midiAccess.onstatechange = () => {
          this.setupInputs();
          if (this.onDevicesChangedCallback) {
            this.onDevicesChangedCallback(this.getDevices());
          }
        };
      }

      return true;
    } catch (err) {
      console.error("Failed to get MIDI access:", err);
      return false;
    }
  }

  setSelectedDevice(deviceId: string) {
    this.selectedDeviceId = deviceId;
    this.setupInputs();
  }

  setListening(listening: boolean) {
    this.isListening = listening;
    if (!listening) {
      if (this.midiAccess) {
        this.midiAccess.inputs.forEach((input: any) => {
          input.onmidimessage = null;
        });
      }
    } else {
      this.setupInputs();
    }
  }

  getDevices(): MidiDeviceInfo[] {
    if (!this.midiAccess) return [];
    const devices: MidiDeviceInfo[] = [];
    this.midiAccess.inputs.forEach((input: any) => {
      const name = input.name || `MIDI Device (${input.id})`;
      const isVirtual = /loopmidi|loopbe|virtual|iac|midi yoke|tobias/i.test(name);
      devices.push({
        id: input.id,
        name,
        manufacturer: input.manufacturer,
        state: input.state,
        isVirtual,
      });
    });
    return devices;
  }

  private setupInputs() {
    if (!this.midiAccess || !this.isListening) return;

    this.midiAccess.inputs.forEach((input: any) => {
      input.onmidimessage = null;

      if (this.selectedDeviceId === 'all' || this.selectedDeviceId === input.id) {
        input.onmidimessage = this.handleMidiMessage;
      }
    });
  }

  private handleMidiMessage = (event: any) => {
    if (!this.isListening || !event.data || event.data.length < 2) return;

    const [status, note, velocity] = event.data;
    const command = status >> 4;

    // Command 9 = Note On, velocity > 0 is key press
    if (command === 9 && velocity > 0) {
      if (this.onActivityCallback) {
        this.onActivityCallback(note, velocity);
      }
    }
  };

  destroy() {
    if (this.midiAccess) {
      this.midiAccess.inputs.forEach((input: any) => {
        input.onmidimessage = null;
      });
      this.midiAccess.onstatechange = null;
      this.midiAccess = null;
    }
  }
}
