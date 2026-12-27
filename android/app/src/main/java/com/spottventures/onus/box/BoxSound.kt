package com.spottventures.onus.box

/**
 * Whether the song in the small Suno player sounds, worked out from outside. That player tells ONUS nothing, and Android
 * only says which players sound on the phone, not whose they are. So a new player counts as the box's when the box was just
 * asked to play, when ONUS is on the screen, or when nothing else sounds. `P` is Android's own mark for one player.
 * No Android in here, so it can be tested without a phone (BoxSoundTest).
 */
class BoxSound<P> {
    enum class State {
        /** No box. */
        CLOSED,
        /** Asked to play, nothing heard yet. */
        OPENING,
        ON,
        /** Paused by ONUS, on the listener's word. */
        HELD,
        /** Went quiet by itself: a pause in the box, a call, or no signal. It may go on. */
        QUIET,
        /** Quiet for good, or another app plays. The box is still there, but nothing keeps the app awake for it. */
        IDLE,
    }

    var state = State.CLOSED
        private set
    private var mine = emptySet<P>()
    private var others = emptySet<P>()
    private var since = 0L

    /** The phone has to keep ONUS going now. */
    val awake get() = state != State.CLOSED && state != State.IDLE

    fun open(active: Set<P>, now: Long) {
        mine = emptySet()
        others = active
        to(State.OPENING, now)
    }

    fun close() {
        mine = emptySet()
        others = emptySet()
        state = State.CLOSED
    }

    fun hold(now: Long) = to(State.HELD, now)

    /** The box may play again: ONUS let go, or the listener pressed play in it. */
    fun release(now: Long) = to(if (mine.isEmpty()) State.OPENING else State.ON, now)

    /** Another app took the sound for good while the box was paused. */
    fun lost(now: Long) = to(State.IDLE, now)

    fun look(active: Set<P>, visible: Boolean, inCall: Boolean, now: Long) {
        if (state == State.CLOSED) return
        mine = mine intersect active
        others = others intersect active
        val fresh = active - mine - others
        if (fresh.isNotEmpty()) {
            val asked = state == State.OPENING || state == State.QUIET && others.isEmpty()
            if (mine.isEmpty() && state != State.HELD && (visible || asked)) mine = fresh else others = others + fresh
        }
        when (state) {
            State.HELD -> if (!visible && now - since > HELD_MS) to(State.IDLE, now)
            else -> when {
                mine.isNotEmpty() -> if (state != State.ON) to(State.ON, now)
                state == State.ON -> to(State.QUIET, now)
                state == State.OPENING -> if (now - since > OPEN_MS) to(State.QUIET, now)
                state == State.QUIET -> if (inCall) since = now else if (now - since > (if (others.isEmpty() || visible) QUIET_MS else OTHER_MS)) to(State.IDLE, now)
            }
        }
    }

    private fun to(s: State, now: Long) {
        state = s
        since = now
    }

    companion object {
        /** A slow connection may need this long to start a song. */
        const val OPEN_MS = 45_000L
        /** A lost signal or a short interruption. A call has no limit. */
        const val QUIET_MS = 3 * 60_000L
        /**
         * Another app sounds. A voice message or a clip gives the sound back when it ends, and the song goes on. Music keeps
         * it, and is let through before its next song could be taken for the box's.
         */
        const val OTHER_MS = 90_000L
        /** As long as Android's own media library keeps a paused song. */
        const val HELD_MS = 10 * 60_000L
    }
}
