import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import { Axis, type AxisAlternativeController, type AxisAlternativeControllerData } from 'axis-api';

interface SerialConnection {
    port: SerialPort;
    controller: AxisAlternativeController | null;
    reader: ReadableStreamDefaultReader<Uint8Array> | null;
}

class SerialControllerManager {
    private static readonly _BAUD_RATE: number = 115200;
    private static readonly _RESET_PULSE_DURATION: number = 150;
    private static readonly _LINE_END: string = '\r\n';
    private static readonly _PING: string = '\r\ntype:ping\r\n';
    private static readonly _MESSAGE_START: string = 'type:';
    private static readonly _FIELD_SEPARATOR: string = '__';
    private static readonly _VALUE_SEPARATOR: string = ':';
    private static readonly _READY_TYPE: string = 'ready';
    private static readonly _ALTERNATIVE_TYPE: string = 'alternative';
    private static readonly _PORT_CONNECT_EVENT: string = 'connect';
    private static readonly _PORT_REQUEST_CANCELED_ERROR: string = 'NotFoundError';
    private static readonly _DEVICE_LOST_ERROR: string = 'NetworkError';
    private static readonly _FIRST_SLOT: number = 3;

    private readonly _connections = new Map<SerialPort, SerialConnection>();
    private _nextSlot = SerialControllerManager._FIRST_SLOT;

    public init(): void {
        if (!('serial' in navigator)) return;
        this._addCallbacks();
        void this._connectGrantedPorts();
        if (DebugManager.isActive) this._setupDebug();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        navigator.serial.addEventListener(SerialControllerManager._PORT_CONNECT_EVENT, this._onPortConnect);
    }

    private _removeCallbacks(): void {
        navigator.serial.removeEventListener(SerialControllerManager._PORT_CONNECT_EVENT, this._onPortConnect);
    }

    public isControllerConnected(name: string): boolean {
        for (const connection of this._connections.values()) {
            if (connection.controller?.name === name) return true;
        }
        return false;
    }

    private readonly _onPortConnect = (e: Event): void => {
        if (e.target instanceof SerialPort) void this._connect(e.target);
    };

    private async _connectGrantedPorts(): Promise<void> {
        const ports = await navigator.serial.getPorts();
        await Promise.all(ports.map((port) => this._connect(port)));
    }

    private async _requestPort(): Promise<void> {
        let port: SerialPort;
        try {
            port = await navigator.serial.requestPort();
        } catch (error) {
            if (this._isDomError(error, SerialControllerManager._PORT_REQUEST_CANCELED_ERROR)) return;
            throw error;
        }
        await this._connect(port);
    }

    private async _connect(port: SerialPort): Promise<void> {
        if (this._connections.has(port) || AxisManager.isOnMachine) return;
        const connection: SerialConnection = { port, controller: null, reader: null };
        this._connections.set(port, connection);
        try {
            await port.open({ baudRate: SerialControllerManager._BAUD_RATE });
            await this._communicate(connection);
        } finally {
            this._disconnect(connection);
        }
    }

    private async _communicate(connection: SerialConnection): Promise<void> {
        const reading = this._readLines(connection);
        try {
            await this._resetBoard(connection.port);
            await this._ping(connection.port);
        } catch (error) {
            await connection.reader?.cancel();
            throw error;
        } finally {
            await reading.finally(() => connection.port.close());
        }
    }

    private async _resetBoard(port: SerialPort): Promise<void> {
        await port.setSignals({ dataTerminalReady: false, requestToSend: false });
        await new Promise((resolve) => setTimeout(resolve, SerialControllerManager._RESET_PULSE_DURATION));
        await port.setSignals({ dataTerminalReady: true, requestToSend: true });
    }

    private async _ping(port: SerialPort): Promise<void> {
        if (!port.writable) throw new Error('[SerialControllerManager]: the port is not writable');
        const writer = port.writable.getWriter();
        try {
            await writer.write(new TextEncoder().encode(SerialControllerManager._PING));
        } finally {
            writer.releaseLock();
        }
    }

    private async _readLines(connection: SerialConnection): Promise<void> {
        if (!connection.port.readable) throw new Error('[SerialControllerManager]: the port is not readable');
        const reader = connection.port.readable.getReader();
        connection.reader = reader;
        const decoder = new TextDecoder();
        let buffer = '';
        try {
            for (;;) {
                const { value, done } = await reader.read();
                if (done) return;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split(SerialControllerManager._LINE_END);
                buffer = lines.pop() ?? '';
                for (const line of lines) this._readLine(connection, line);
            }
        } catch (error) {
            if (!this._isDomError(error, SerialControllerManager._DEVICE_LOST_ERROR)) throw error;
        } finally {
            connection.reader = null;
            reader.releaseLock();
        }
    }

    private _readLine(connection: SerialConnection, line: string): void {
        const messageStart = line.lastIndexOf(SerialControllerManager._MESSAGE_START);
        if (messageStart < 0) return;
        const { type, ...fields } = this._parseLine(line.slice(messageStart));
        if (type === SerialControllerManager._READY_TYPE) this._accept(connection, fields.controller);
        else if (type === SerialControllerManager._ALTERNATIVE_TYPE) connection.controller?.messageHandler(fields);
    }

    private _parseLine(line: string): AxisAlternativeControllerData {
        const data: AxisAlternativeControllerData = {};
        for (const field of line.split(SerialControllerManager._FIELD_SEPARATOR)) {
            const separatorIndex = field.indexOf(SerialControllerManager._VALUE_SEPARATOR);
            if (separatorIndex <= 0) continue;
            data[field.slice(0, separatorIndex)] = field.slice(separatorIndex + 1);
        }
        return data;
    }

    private _accept(connection: SerialConnection, name: string | undefined): void {
        if (!name || connection.controller) return;
        connection.controller = Axis.getAlternativeController(name);
        connection.controller.connectHandler(this._nextSlot);
        this._nextSlot += 1;
    }

    private async _closePorts(): Promise<void> {
        for (const connection of this._connections.values()) await connection.reader?.cancel();
    }

    private _disconnect(connection: SerialConnection): void {
        this._connections.delete(connection.port);
        connection.controller?.disconnectHandler();
    }

    private _isDomError(error: unknown, name: string): boolean {
        return error instanceof DOMException && error.name === name;
    }

    private _setupDebug(): void {
        const serialFolder = DebugManager.addFolder('Serial Controllers');
        serialFolder.addButton({ title: 'connect' }).on('click', () => void this._requestPort());
        serialFolder.addButton({ title: 'disconnect' }).on('click', () => void this._closePorts());
    }
}

export default new SerialControllerManager();
