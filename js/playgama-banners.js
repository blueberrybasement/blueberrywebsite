(function () {
  "use strict";

  const slot = document.querySelector("[data-playgama-banner]");
  if (!slot || location.protocol !== "https:" ||
      !["blueberrybasement.com", "www.blueberrybasement.com"].includes(location.hostname) ||
      !("IntersectionObserver" in window)) return;

  const sdkUrl = "https://playgama.com/ads/v0.3.js?clid=p_c433487f-1408-4698-96d3-7acd06834b3e";
  // Use the same Funding Choices publisher as Playgama's v0.3 SDK.
  const consentUrl = "https://fundingchoicesmessages.google.com/i/23211928466?ers=3";
  const bannerSizes = [[728, 90], [320, 50], [300, 50]];
  let advertisingAllowed = false;
  let requested = false;
  let banner;
  let sizeObserver;

  function loadScript(src) {
    const script = document.createElement("script");
    script.src = src;
    return new Promise((resolve, reject) => {
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", reject, { once: true });
      document.head.append(script);
    });
  }

  function removeBanner() {
    sizeObserver?.disconnect();
    slot.remove();
    const activeBanner = banner;
    banner = undefined;
    activeBanner?.destroy?.();
  }

  async function showBanner() {
    try {
      await loadScript(sdkUrl);
      if (!advertisingAllowed) return;
      const ads = window.pgAds;
      await ads.init();
      if (!advertisingAllowed) return;

      const sizes = bannerSizes.filter(([width]) => width <= slot.clientWidth);
      if (!sizes.length) return;

      const label = document.createElement("p");
      label.className = "page-ad-label";
      label.textContent = slot.dataset.playgamaBanner;

      const creative = document.createElement("div");
      creative.id = "playgama-banner";
      creative.className = "page-ad-creative";
      const [width, height] = sizes[0];
      creative.style.setProperty("--banner-width", `${width}px`);
      creative.style.setProperty("--banner-height", `${height}px`);
      slot.replaceChildren(label, creative);

      banner = await ads.requestPageAd({
        el: creative.id,
        type: "banner_1",
        sizes,
        refresh: 0
      });

      if (!advertisingAllowed) {
        removeBanner();
        return;
      }

      function reveal() {
        if (!advertisingAllowed || slot.hasAttribute("data-banner-rendered")) return;
        if (slot.clientWidth < width) {
          removeBanner();
          return;
        }
        slot.setAttribute("data-banner-rendered", "");
        slot.removeAttribute("inert");
        if ("ResizeObserver" in window) {
          sizeObserver = new ResizeObserver(() => {
            if (slot.clientWidth < width) removeBanner();
          });
          sizeObserver.observe(slot);
        }
      }

      banner.addEventListener("rendered", reveal, { once: true });
      banner.addEventListener("empty", removeBanner, { once: true });

      if (banner.state === "showing") reveal();
      if (banner.state === "empty") removeBanner();
    } catch {
      removeBanner();
    }
  }

  function loadConsent() {
    const consent = window.googlefc ||= {};
    consent.callbackQueue ||= [];
    consent.callbackQueue.push({
      CONSENT_DATA_READY() {
        window.__tcfapi?.("addEventListener", 2, (data, success) => {
          if (!success || (data.eventStatus !== "tcloaded" && data.eventStatus !== "useractioncomplete")) return;
          advertisingAllowed = data.gdprApplies === false ||
            (data.gdprApplies === true && data.purpose?.consents?.[1] === true);
          if (!advertisingAllowed && requested) removeBanner();
          if (!advertisingAllowed || requested || slot.clientWidth < 300) return;
          requested = true;
          void showBanner();
        });
      }
    });

    const settings = document.querySelector("[data-ad-privacy-settings]");
    if (settings) {
      consent.callbackQueue.push({
        CONSENT_API_READY() {
          if (typeof window.googlefc.showRevocationMessage !== "function") return;
          settings.hidden = false;
          settings.addEventListener("click", () => {
            window.googlefc.callbackQueue.push(window.googlefc.showRevocationMessage);
          });
        }
      });
    }

    void loadScript(consentUrl).catch(removeBanner);
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadConsent();
  }, { rootMargin: "650px 0px" });

  observer.observe(slot);
})();
