(() => {
    const root = document.documentElement;
    const themeMedia = window.matchMedia('(prefers-color-scheme: dark)');
    const themeNames = ['system', 'light', 'dark'];

    function applyTheme(preference, savePreference = false) {
        const theme = preference === 'system'
            ? (themeMedia.matches ? 'dark' : 'light')
            : preference;
        root.dataset.themePreference = preference;
        root.dataset.theme = theme;

        const button = document.getElementById('siteThemeToggle');
        if (button) {
            const nextPreference = themeNames[
                (themeNames.indexOf(preference) + 1) % themeNames.length
            ];
            const nextLabel = nextPreference === 'system'
                ? 'system theme'
                : `${nextPreference} mode`;
            const label = `Appearance: ${preference[0].toUpperCase()}${preference.slice(1)}. Activate to switch to ${nextLabel}.`;
            button.setAttribute('aria-label', label);
            button.title = label;
            button.innerHTML = preference === 'system'
                ? '<i class="fa-solid fa-circle-half-stroke" aria-hidden="true"></i>'
                : theme === 'dark'
                    ? '<i class="fa-solid fa-moon" aria-hidden="true"></i>'
                    : '<i class="fa-solid fa-sun" aria-hidden="true"></i>';
        }

        const themeColor = document.querySelector('meta[name="theme-color"]');
        if (themeColor) {
            themeColor.content = theme === 'dark' ? '#151613' : '#f7f6f1';
        }

        if (savePreference) {
            try {
                window.localStorage.setItem('siteTheme', preference);
            } catch (error) {
                // The selected theme remains active until this page is closed.
            }
        }

        window.dispatchEvent(new CustomEvent('site-theme-change', {
            detail: { theme, preference },
        }));
    }

    function syncTradingViewTheme(theme) {
        document.querySelectorAll('.tradingview-widget-container script[src*="embed-widget-"]').forEach((script) => {
            let config;
            try {
                config = JSON.parse(script.textContent);
            } catch (error) {
                console.warn('Skipping TradingView theme update for invalid widget configuration.', error);
                return;
            }
            if (!config || typeof config !== 'object' || config.colorTheme === theme) {
                return;
            }

            config.colorTheme = theme;
            const replacement = document.createElement('script');
            replacement.src = script.src;
            replacement.async = true;
            replacement.type = script.type;
            replacement.textContent = JSON.stringify(config);
            const widget = script.closest('.tradingview-widget-container')
                ?.querySelector('.tradingview-widget-container__widget');
            if (widget) {
                widget.replaceChildren();
            }
            script.replaceWith(replacement);
        });
    }

    function updateScrollState() {
        const header = document.querySelector('header.sticky');
        const progress = document.getElementById('siteScrollProgress');
        if (header) {
            header.classList.toggle('is-scrolled', window.scrollY > 12);
        }
        if (progress) {
            const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
            const progressAmount = scrollableHeight > 0
                ? Math.min(window.scrollY / scrollableHeight, 1)
                : 0;
            progress.style.transform = `scaleX(${progressAmount})`;
        }
    }

    function initializePageMotion() {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reducedMotion && 'IntersectionObserver' in window) {
            const elements = document.querySelectorAll([
                '.academy-section-heading',
                '.academy-card',
                '.academy-course-item',
                '.academy-program-card',
                '.platform-card',
                '.legal-content section',
                '.product-container',
                '.subscription-plan-style',
                '.mainstage-insight',
                '.ss-insight-img',
                '.ss-insight-txt',
            ].join(','));

            if (elements.length) {
                const observer = new IntersectionObserver((entries, currentObserver) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) {
                            return;
                        }
                        entry.target.classList.add('is-visible');
                        entry.target.addEventListener('animationend', () => {
                            entry.target.classList.remove('reveal-on-scroll');
                        }, { once: true });
                        currentObserver.unobserve(entry.target);
                    });
                }, { threshold: 0.08, rootMargin: '0px 0px -28px 0px' });

                elements.forEach((element, index) => {
                    element.classList.add('reveal-on-scroll');
                    element.style.setProperty('--reveal-delay', `${(index % 5) * 55}ms`);
                    observer.observe(element);
                });
                document.body.classList.add('motion-ready');
            }
        }

        updateScrollState();
    }

    function initializeThemeAndMotion() {
        const preference = root.dataset.themePreference || 'system';
        applyTheme(preference);

        const themeButton = document.getElementById('siteThemeToggle');
        if (themeButton) {
            themeButton.addEventListener('click', () => {
                const currentPreference = root.dataset.themePreference || 'system';
                const nextPreference = themeNames[
                    (themeNames.indexOf(currentPreference) + 1) % themeNames.length
                ];
                applyTheme(nextPreference, true);
            });
        }

        themeMedia.addEventListener('change', () => {
            if (root.dataset.themePreference === 'system') {
                applyTheme('system');
            }
        });
        window.addEventListener('site-theme-change', (event) => {
            syncTradingViewTheme(event.detail.theme);
        });
        window.setTimeout(() => syncTradingViewTheme(root.dataset.theme), 250);

        initializePageMotion();
    }

    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState, { passive: true });
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeThemeAndMotion, { once: true });
    } else {
        initializeThemeAndMotion();
    }
})();

$(document).ready(function () {
 
    // Dropdown Menu for Profil displaying functionality
    let canFadeOut = true;
    $("#dropdownMenu").click(function (event) {
        event.preventDefault();
        event.stopPropagation();
        $("#myDropdown").fadeToggle(300); 
    });
    $("#dropdownMenu").mouseenter(function (event) {
        event.stopPropagation();
        $("#myDropdown").stop(false, true).fadeIn(300); 
        $("#myDropdownBag").stop(false, true).fadeOut(300); 
        canFadeOut = false;
        setTimeout(function() {
            canFadeOut = true;
        }, 300);
    });
    $("#myDropdown").mouseleave(function (event) {
        if (canFadeOut) {
            $("#myDropdown").stop(false, true).fadeOut(300); 
        }
    });
    $(document).on("click", function (event) {
        if (!$(event.target).closest("#dropdownMenu").length && !$(event.target).closest("#myDropdown").length) {
            if (canFadeOut) {
                $("#myDropdown").stop(false, true).fadeOut(300); 
            }
        }
    });

    // Showing miniature shopping bag only when badge > 0 (badge is derived from bag_items count)
    if ($('span.badge').length > 0) {
        $("#dropdownBag").mouseenter(function (event) {
            event.stopPropagation();
            $("#myDropdownBag").toggleClass("show");
            $("#myDropdown").removeClass("show");
        });
    }
    $("#myDropdownBag").mouseleave(function (event) {
        $("#myDropdownBag").removeClass("show");
    });
    $(document).on("click", function (event) {
        if (!$(event.target).closest("#dropdownBag").length && !$(event.target).closest("#myDropdownBag").length) {
            $("#myDropdownBag").removeClass("show");
        }
    });

     // FAQ toggling answers
    $('.faq-question').click(function(){
        $(this).next('.faq-answer').slideToggle();
        $(this).find('i').toggleClass('fa-angle-down fa-angle-up');
        $('.faq-question').not(this).next('.faq-answer:visible').slideUp();
        $('.faq-question').not(this).find('i.fa-angle-up').removeClass('fa-angle-up').addClass('fa-angle-down');
    });

    // Footer Switch color of title on hover
    $('.footer-element-container').hover(
        function() {
            $(this).find('.text-secondary-custom:first').addClass('text-highlight').removeClass('text-secondary-custom');
        },
        function() {
            $(this).find('.text-highlight:first').addClass('text-secondary-custom').removeClass('text-highlight');
        }
    );

    // Hover color Effekt für Developed By Footer
    $('.footer-links').hover(
        function() {
            $(this).find('span').addClass('text-white');
            $(this).find('i').addClass('theme-color');
        }, 
        function() {
            $(this).find('span').removeClass('text-white');
            $(this).find('i').removeClass('theme-color');
        }
    );

    // Skript um Footer immer am ende vom Viewport anzuheften egal wie viel Content vorhanden ist
    function adjustFooter() {
        var bodyHeight = $('body').outerHeight();
        var windowHeight = $(window).height();
        if (bodyHeight > windowHeight * 0.8) {
          $('footer').addClass('footer-static');
          $('footer').removeClass('footer-absolute');
        } else {
          $('footer').removeClass('footer-static');
          $('footer').addClass('footer-absolute');
        }
      }
      adjustFooter(); 
      $(window).resize(adjustFooter);
});













  
  
  