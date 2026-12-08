function addAnimationCanvas() {
    const COLORS = ['#FFD700', '#00FF9F', '#A259FF', '#FF6B00', '#18FFFF', '#FF006E'];
        const DOT_COUNT = 20;

        const canvas = document.getElementById('color-dots-canvas');
        const ctx = canvas.getContext('2d');
        let width = window.innerWidth;
        let height = window.innerHeight;

        canvas.width = width;
        canvas.height = height;

        // Update size on resize
        window.addEventListener('resize', () => {
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = width;
            canvas.height = height;
        });

        // Generate random dots
        const dots = Array.from({ length: DOT_COUNT }).map(() => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 1 + Math.random() * 1,
            color: COLORS[Math.floor(Math.random() * COLORS.length)],
            dx: (Math.random() - 0.5) * 0.3,
            dy: (Math.random() - 0.5) * 0.3,
            alpha: 0.3 + Math.random() * 0.5
        }));

        function animate() {
            ctx.clearRect(0, 0, width, height);
            for (let dot of dots) {
                // Move dot
                dot.x += dot.dx;
                dot.y += dot.dy;

                // Bounce off edges
                if (dot.x < 0 || dot.x > width) dot.dx *= -1;
                if (dot.y < 0 || dot.y > height) dot.dy *= -1;

                // Draw glow
                // ctx.save();
                // ctx.globalAlpha = dot.alpha * 0.3;
                // ctx.beginPath();
                // ctx.arc(dot.x, dot.y, dot.r * 3, 0, 2 * Math.PI);
                // ctx.fillStyle = dot.color;
                // ctx.shadowColor = dot.color;
                // ctx.shadowBlur = 16;
                // ctx.fill();
                // ctx.restore();

                // Draw solid center
                ctx.save();
                ctx.globalAlpha = dot.alpha;
                ctx.beginPath();
                ctx.arc(dot.x, dot.y, dot.r * 2, 0, 2 * Math.PI);
                ctx.fillStyle = dot.color;
                ctx.shadowColor = dot.color;
                ctx.shadowBlur = 8;
                ctx.fill();
                ctx.restore();
            }
            requestAnimationFrame(animate);
        }
        animate();
}


document.addEventListener('DOMContentLoaded', function() {
    const toggleNav = document.querySelector('.toggle-nav');
    const navbar = document.querySelector('.navbar');
    const pageOverlay = document.querySelector('.page-overlay');
    
    if (toggleNav) {
        toggleNav.addEventListener('click', function(e) {
            e.preventDefault();
            navbar.classList.toggle('navbar-mobile-on');
            document.body.classList.toggle('nav-shown');
        });
    }
    
    // Close menu when clicking outside
    if (pageOverlay) {
        pageOverlay.addEventListener('click', function() {
            navbar.classList.remove('navbar-mobile-on');
            document.body.classList.remove('nav-shown');
        });
    }
});
// Smooth scrolling for navigation links
document.addEventListener('DOMContentLoaded', function() {
    addAnimationCanvas();
    // Handle navigation clicks
    const navLinks = document.querySelectorAll('.floating-nav .nav-link');
    
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            
            // Remove active class from all links
            navLinks.forEach(navLink => navLink.classList.remove('active'));
            
            // Add active class to clicked link
            this.classList.add('active');
            
            // Get target section
            const targetId = this.getAttribute('href');
            if (targetId === '#home') {
                document.documentElement.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                const targetSection = document.querySelector(targetId);
                if (targetSection) {
                    targetSection.scrollIntoView({ behavior: 'smooth' });
                }
            }
        });
    });

    // Update active nav link based on scroll position
    window.addEventListener('scroll', function() {
        const sections = document.querySelectorAll('section');
        const scrollPos = window.scrollY + 100;
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.offsetHeight;
            const sectionId = section.getAttribute('id');
            
            if (scrollPos >= sectionTop && scrollPos < sectionTop + sectionHeight) {
                navLinks.forEach(link => {
                    link.classList.remove('active');
                    if (link.getAttribute('href') === `#${sectionId}`) {
                        link.classList.add('active');
                    }
                });
            }
        });
        
        // Handle home section (hero)
        if (window.scrollY < 100) {
            navLinks.forEach(link => {
                link.classList.remove('active');
                if (link.getAttribute('href') === '#home') {
                    link.classList.add('active');
                }
            });
        }
    });

    // Handle CTA button clicks
    const ctaButtons = document.querySelectorAll('.cta-btn, .launch-btn');
    ctaButtons.forEach(button => {
        button.addEventListener('click', function() {
            // Add click animation
            this.style.transform = 'scale(0.95)';
            setTimeout(() => {
                this.style.transform = '';
            }, 150);
            
            // You can add actual launch functionality here
            console.log('Launch Bot clicked!');
        });
    });

    // Add parallax effect to hero section and dynamic navigation
    let navTimeout;
    const floatingNav = document.getElementById('floatingNav');
    
    window.addEventListener('scroll', function() {
        const scrolled = window.pageYOffset;
        const heroVisual = document.querySelector('.hero-visual');
        if (heroVisual) {
            heroVisual.style.transform = `translateY(${scrolled * 0.1}px)`;
        }
        
        // Show navigation when scrolling
        if (floatingNav) {
            floatingNav.style.opacity = '1';
            floatingNav.style.transform = 'translateX(-50%) translateY(0)';
            
            // Clear existing timeout
            clearTimeout(navTimeout);
            
            // Hide navigation after 3 seconds of no scrolling
            navTimeout = setTimeout(() => {
                if (window.pageYOffset > 100) {
                    floatingNav.style.opacity = '0.7';
                    floatingNav.style.transform = 'translateX(-50%) translateY(10px)';
                }
            }, 3000);
        }
    });
    
    // Show navigation on hover
    if (floatingNav) {
        floatingNav.addEventListener('mouseenter', function() {
            this.style.opacity = '1';
            this.style.transform = 'translateX(-50%) translateY(0)';
            clearTimeout(navTimeout);
        });
    }

    // Add hover effects to feature cards
    const featureCards = document.querySelectorAll('.feature-card');
    featureCards.forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-5px) scale(1.02)';
        });
        
        card.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0) scale(1)';
        });
    });
});
