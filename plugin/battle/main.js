import { createFetchBytes } from './fetch-bytes.js';
import { mark } from './marks.js';
import { startStoryLink, openSettings, currentSettings, soundFeed, openLang, queueAction, storyNow, onStoryChange, showWindow, hideWindow, resumeHere, openHere, toggleAux, debugAdd, debugEdit, debugHeal, debugBadges, debugLock, fishCast, fishPeek, writeBotTravel, quickImport, importLater, battleFormat, watchReplies,
  sendTravel, mapZoomNow, setMapZoom, panelShiftNow, setPanelShift, taleValues, setTale, voicePacks } from './story-link.js';
import { startPanel } from '../panel/panel.js'; // right panel
import { createPanelScreens } from '../panel/screens.js';
import { createPanelPictures } from '../panel/pictures.js'; // where party / box pictures come from
import { createSounds } from '../panel/sounds.js';
import { DEFAULT_ASSET_BASE } from '../../view/assets.js'; // the PokeRogue assets those sounds come from (the battle view's)
import { probeImage, pokerogueStillUrl } from '../panel/picture-steps.js';
import { defringeAddress } from '../panel/defringe.js'; // badge pictures' light edge off, for the badge case's dark stage
import { measureBoxSprite } from '../panel/box-sprites.js';
import { personaName } from './persona.js'; // OT = my persona
import { createMapWindow } from '../panel/map-window.js';
import { createMapFiles } from './map-files.js'; // the maps: downloaded once, then from this device
import { onMaps } from '../../story/map-data.mjs';
import { useMainDocument, frameMoved, frameSlide, frameLeave, SLIDE_MS } from './stage.js'; // window placement = chat area
import { POKE_BALL_ICON } from './settings.js'; // menu icon = the Poke Ball in the settings window header
import { guardContextMenu } from './contextmenu.js';

mark('pb:script');
guardContextMenu(globalThis.document);

(async () => {
  const fetchBytes = createFetchBytes(risuai); // one for the error window, the panel screens and the panel pictures
  try {
    // plugin settings screen
    await risuai.registerSetting('PokéTale', () => openSettings().catch(console.error), POKE_BALL_ICON, 'html', 'poke-battle-setting');
  } catch (error) {
    const owner = {};
    const { mountBattle } = await import('./runtime.js');
    const app = mountBattle({ fetchBytes, onClose: () => hideWindow(owner), lang: await openLang() });
    app.showError(error);
    try { await showWindow(owner); } catch (showError) { app.showError(showError); }
  }

  try {
    await risuai.registerButton({ name: 'PokéTale', icon: POKE_BALL_ICON, iconType: 'html', location: 'chat', id: 'poke-battle-menu' },
      () => openSettings().catch(console.error));
  } catch (error) { console.warn('[poke-battle] 입력창 메뉴 단추를 달지 못함', error); }

  const pictures = createPanelPictures({ route: () => currentSettings().panelPicture, probe: probeImage, fetchBytes, still: pokerogueStillUrl,
    boxZoom: address => measureBoxSprite(address, fetchBytes, currentSettings().panelPicture),
    clean: (address, viaHost) => defringeAddress(address, viaHost ? fetchBytes : null) });
  // one sound player, in this page (not the host's), at the volume settings now
  const sound = createSounds({ assetBase: DEFAULT_ASSET_BASE, settings: currentSettings, volume: soundFeed, fetchBytes });
  // Story link: cards and buttons in messages (story-link.js).
  try { await startStoryLink({ pictures, sound }); } catch (error) { console.warn('[poke-battle] 이야기 연결을 켜지 못함', error); }

  const maps = createMapFiles({ open: () => risuai.getLocalPluginStorage(), fetchBytes });
  void maps.restore();

  try {
    const doc = await risuai.getRootDocument();
    if (doc) {
      useMainDocument(doc, () => currentSettings().aboveOthers, () => currentSettings().debug);
      const screens = createPanelScreens({ fetchBytes, settings: currentSettings, volume: soundFeed, voicePacks: voicePacks.source, lang: openLang, battleFormat,
        show: showWindow, hide: hideWindow, replies: watchReplies, sound, trainer: () => personaName(risuai).catch(() => null) });
      const MAP_OWNER = {};
      const mapWindow = createMapWindow({ maps, show: at => showWindow(MAP_OWNER, { at, quiet: true, base: true, hold: true, warm: () => mapWindow.painted(), onTop: top => mapWindow.onTop(top) }), hide: () => hideWindow(MAP_OWNER), move: frameMoved, slide: frameSlide, leave: frameLeave, leaveMs: SLIDE_MS, saveZoom: setMapZoom });
      await startPanel({ doc, mapWindow, mapZoom: mapZoomNow, travelTo: sendTravel, read: storyNow, queueAction, screens, changes: fn => { const offs = [onStoryChange(fn), onMaps(() => fn()), maps.onChange(({ step }) => { if (step === 'fail') fn(); })]; return () => offs.forEach(off => off()); }, resume: resumeHere, toggleAux, debugAdd, debugEdit, debugHeal, debugBadges, debugLock, fish: fishCast, fishPeek, openBattle: openHere, botTravel: writeBotTravel, quickImport, importLater, pictures,
        place: () => currentSettings().outsideScreens, shift: panelShiftNow, open: () => currentSettings().panelOpen, trainer: () => personaName(risuai).catch(() => null),

        stay: () => currentSettings().panelStay, drag: () => currentSettings().panelDrag, moveShift: setPanelShift,
        // the settings tab's PokeTale rows and its button to the settings window
        tale: taleValues, setTale, openSettings, sound });
    }
  } catch (error) { console.warn('[poke-battle] 오른쪽 패널을 끼우지 못함', error); }
})();
