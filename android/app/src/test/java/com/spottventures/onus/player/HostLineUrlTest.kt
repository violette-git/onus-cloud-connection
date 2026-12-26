package com.spottventures.onus.player

import org.junit.Assert.assertEquals
import org.junit.Test

class HostLineUrlTest {
    @Test
    fun theLineComesFromTheSiteTheAudioComesFrom() {
        assertEquals(
            "https://onus-2rv.pages.dev/radio/host-break?ch=flagship&item=12&at=1766700000000&part=line",
            HostVoice.hostLineUrl("https://onus-2rv.pages.dev/radio/audio/", "flagship", "12", 1766700000000)
        )
    }
}
