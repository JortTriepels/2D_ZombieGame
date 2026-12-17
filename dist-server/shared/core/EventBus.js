export class EventBus {
    listeners = [];
    subscribe(listener) {
        this.listeners.push(listener);
        return () => {
            const idx = this.listeners.indexOf(listener);
            if (idx !== -1)
                this.listeners.splice(idx, 1);
        };
    }
    emit(event) {
        for (let i = 0; i < this.listeners.length; i++) {
            this.listeners[i](event);
        }
    }
    clear() {
        this.listeners.length = 0;
    }
}
//# sourceMappingURL=EventBus.js.map