// Pass The Popcorn's web receiver: plays what the phone app casts on a
// Chromecast or Google TV that does not have the Pass The Popcorn TV app,
// and shows a details card for it.
//
// The phone and this page agree on lib/services/cast/cast_protocol.dart.

const NAMESPACE = 'urn:x-cast:com.iteration18.passthepopcorn';

// How long the card stays up when playback starts.
const DETAILS_ON_START_MS = 8000;

const context = cast.framework.CastReceiverContext.getInstance();
const player = context.getPlayerManager();
const messages = cast.framework.messages;

const details = {
  root: document.getElementById('details'),
  poster: document.getElementById('details-poster'),
  title: document.getElementById('details-title'),
  subtitle: document.getElementById('details-subtitle'),
  overview: document.getElementById('details-overview'),
};

// Set only while the card is due to hide by itself.
let hideTimer = null;

function showDetails(forMs) {
  if (!details.title.textContent) return;
  details.root.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = null;
  if (forMs) hideTimer = setTimeout(hideDetails, forMs);
}

function hideDetails() {
  clearTimeout(hideTimer);
  hideTimer = null;
  details.root.hidden = true;
}

function fillDetails(data) {
  details.title.textContent = data.title || '';
  details.subtitle.textContent = data.subtitle || '';
  details.overview.textContent = data.overview || '';
  if (data.poster) {
    details.poster.src = data.poster;
    details.poster.hidden = false;
  } else {
    details.poster.removeAttribute('src');
    details.poster.hidden = true;
  }
}

// The phone's details card: {"type": "details", title, subtitle, overview, poster}.
context.addCustomMessageListener(NAMESPACE, (event) => {
  const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
  if (!data || data.type !== 'details') return;
  fillDetails(data);
  showDetails(DETAILS_ON_START_MS);
});

player.setMessageInterceptor(messages.MessageType.LOAD, (request) => {
  const media = request.media;
  if (!media) return request;
  // Older senders put the link in contentId only.
  if (!media.contentUrl && media.contentId) media.contentUrl = media.contentId;
  // IPTV live channels are HLS made of MPEG-TS pieces; CAF assumes AAC
  // audio pieces unless told.
  if (media.contentType === 'application/x-mpegURL') {
    media.hlsSegmentFormat = messages.HlsSegmentFormat.TS;
    media.hlsVideoSegmentFormat = messages.HlsVideoSegmentFormat.MPEG2_TS;
  }
  // The card starts from the load's own title until the phone's message
  // arrives with more.
  const meta = media.metadata || {};
  const custom = media.customData || {};
  const poster = meta.images && meta.images.length ? meta.images[0].url : custom.poster;
  fillDetails({
    title: meta.title || custom.title || '',
    subtitle: meta.subtitle || custom.subtitle || '',
    overview: '',
    poster,
  });
  return request;
});

player.addEventListener(cast.framework.events.EventType.PLAYING, () => {
  // Leave a card that was just shown for a fresh start to time out.
  if (!hideTimer) hideDetails();
});
player.addEventListener(cast.framework.events.EventType.PAUSE, () => showDetails());
player.addEventListener(cast.framework.events.EventType.MEDIA_FINISHED, hideDetails);

const options = new cast.framework.CastReceiverOptions();
options.customNamespaces = {
  [NAMESPACE]: cast.framework.system.MessageType.JSON,
};
// Live TV can sit idle in a pause for a while; give it 20 minutes.
options.maxInactivity = 1200;
context.start(options);
