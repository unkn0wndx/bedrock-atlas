// Si una pantalla falla al dibujarse, la barra lateral sigue funcionando y se puede reintentar.

import { Component } from 'react';
import { t } from '../../../core/i18n/index.mjs';

export default class ScreenErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`La pantalla "${this.props.screenName}" falló:`, error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="screen" data-screen-error="">
        <div className="page">
          <div className="notice notice-error" role="alert">
            <div className="notice-body">
              <strong>{t('Algo falló en {screenName}.', { screenName: this.props.screenName })}</strong>
              <span>{t('Tus datos no se tocaron. Puedes reintentar o ir a otra sección.')}</span>
              <code className="error-detail">{String(this.state.error?.message ?? this.state.error)}</code>
            </div>
          </div>
          <div>
            <button type="button" className="btn" onClick={() => this.setState({ error: null })}>
              {t('Reintentar')}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
