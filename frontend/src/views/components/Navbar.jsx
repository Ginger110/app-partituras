import { useState } from 'react';
import { useApp } from '../../context/useApp';
import { useAuth } from '../../context/useAuth';
import { getDifficultyTier } from '../../utils/difficultyUtils';

const ICONO_SALIR = 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1';

export default function Navbar() {
  const { currentView, setCurrentView, user, theme, toggleTheme, limpiarVistaPrivada } = useApp();
  const { logout, isAuthenticated, abrirLogin, abrirRegistro } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const tier = user ? getDifficultyTier(user.nivel_tecnico) : null;

  const handleLogout = () => {
    limpiarVistaPrivada();
    logout();
    setMobileMenuOpen(false);
  };

  const handleAcceso = (abrir) => {
    abrir();
    setMobileMenuOpen(false);
  };

  const navItems = [
    { id: 'catalogo', label: 'Catálogo', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
    { id: 'subir', label: 'Subir Partitura', icon: 'M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    // Solo para el rol moderador
    ...(user && user.rol === 'moderador'
      ? [{ id: 'moderacion', label: 'Moderación', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' }]
      : [])
  ];

  const handleNavClick = (viewId) => {
    setCurrentView(viewId);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="header-global">
      <div className="header-container">
        {/* Izquierda: Logo de la plataforma */}
        <div className="header-brand" onClick={() => handleNavClick('catalogo')} role="button" tabIndex={0}>
          <div className="brand-logo-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13"></path>
              <circle cx="6" cy="18" r="3"></circle>
              <circle cx="18" cy="16" r="3"></circle>
            </svg>
          </div>
          <div className="brand-titles">
            <span className="brand-name">ScorePulse</span>
          </div>
        </div>

        {/* Centro: Enlaces rápidos de navegación (Desktop) */}
        <nav className="header-nav-desktop" aria-label="Navegación principal">
          {navItems.map((item) => {
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-link ${isActive ? 'nav-link-active' : ''}`}
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={item.icon}></path>
                </svg>
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="nav-counter" title={`${item.badge} obras en tu repertorio`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Derecha: Selector de Modo Oscuro + Avatar de usuario + Indicador de Nivel */}
        <div className="header-user-area">
          {/* Botón de alternancia de Modo Oscuro / Claro */}
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Cambiar a modo claro (☀️)' : 'Cambiar a modo oscuro (🌙)'}
          >
            {theme === 'dark' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5"></circle>
                <line x1="12" y1="1" x2="12" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="23"></line>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                <line x1="1" y1="12" x2="3" y2="12"></line>
                <line x1="21" y1="12" x2="23" y2="12"></line>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>
            )}
          </button>

          {/* Visitante: acceso sin bloquear la vista actual */}
          {!isAuthenticated && (
            <div className="header-auth-actions">
              <button type="button" className="btn-ghost header-auth-btn" onClick={() => abrirLogin()}>
                Iniciar sesión
              </button>
              <button type="button" className="btn-primary header-auth-btn" onClick={() => abrirRegistro()}>
                Registrarse
              </button>
            </div>
          )}

          {/* Con sesión: nivel, perfil y cerrar sesión */}
          {user && (
          <>
          <div
            className="user-level-pill"
            style={{
              backgroundColor: tier.badgeBg,
              color: tier.badgeText,
              borderColor: tier.badgeBorder
            }}
            title={`Tu Nivel Técnico Actual es ${user.nivel_tecnico.toFixed(1)} (${tier.label}). Se recalcula dinámicamente según tus obras aprendidas.`}
            onClick={() => handleNavClick('perfil')}
            role="button"
            tabIndex={0}
          >
            <span className="level-dot" style={{ backgroundColor: tier.dotColor }}></span>
            <span className="level-label">Nivel Técnico</span>
            <span className="level-value font-mono">{user.nivel_tecnico.toFixed(1)}</span>
          </div>

          <div
            className="user-avatar-wrapper"
            onClick={() => handleNavClick('perfil')}
            role="button"
            tabIndex={0}
            title={`${user.nombre} (${user.instrumento_principal})`}
          >
            <img
              src={user.avatar_url}
              alt={user.nombre}
              className="user-avatar-img"
            />
            <span className="avatar-status-badge" style={{ backgroundColor: tier.dotColor }} />
          </div>

          <button
            type="button"
            className="header-user-name"
            onClick={() => handleNavClick('perfil')}
            title="Ver mi perfil"
          >
            {user.nombre}
          </button>

          <button
            type="button"
            className="theme-toggle-btn logout-btn"
            onClick={handleLogout}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d={ICONO_SALIR}></path>
            </svg>
          </button>
          </>
          )}

          {/* Botón menú hamburguesa (Móvil) */}
          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Alternar menú de navegación"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Menú desplegable para Móvil (<= 768px) */}
      {mobileMenuOpen && (
        <div className="mobile-menu-drawer">
          {user && (
            <div className="mobile-user-summary">
              <img src={user.avatar_url} alt="" className="mobile-user-avatar" />
              <div>
                <div className="mobile-user-name">{user.nombre}</div>
                <div className="mobile-user-meta">{user.instrumento_principal} • Nivel {user.nivel_tecnico.toFixed(1)}</div>
              </div>
            </div>
          )}
          {!isAuthenticated && (
            <div className="mobile-auth-actions">
              <button type="button" className="btn-primary" onClick={() => handleAcceso(abrirLogin)}>Iniciar sesión</button>
              <button type="button" className="btn-secondary" onClick={() => handleAcceso(abrirRegistro)}>Registrarse</button>
            </div>
          )}
          <nav className="mobile-nav-links">
            {navItems.map((item) => {
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`mobile-nav-link ${isActive ? 'mobile-nav-link-active' : ''}`}
                  onClick={() => handleNavClick(item.id)}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d={item.icon}></path>
                  </svg>
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="mobile-nav-badge">{item.badge}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mobile-theme-row">
            <span className="mobile-theme-label">Tema de interfaz:</span>
            <button
              type="button"
              className="mobile-theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {theme === 'dark' ? (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="5"></circle>
                    <line x1="12" y1="1" x2="12" y2="3"></line>
                    <line x1="12" y1="21" x2="12" y2="23"></line>
                    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                    <line x1="1" y1="12" x2="3" y2="12"></line>
                    <line x1="21" y1="12" x2="23" y2="12"></line>
                    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
                  </svg>
                  <span>Modo Claro</span>
                </>
              ) : (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                  </svg>
                  <span>Modo Oscuro</span>
                </>
              )}
            </button>
          </div>

          {user && (
            <button type="button" className="mobile-nav-link" onClick={handleLogout}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d={ICONO_SALIR}></path>
              </svg>
              <span>Cerrar sesión</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
