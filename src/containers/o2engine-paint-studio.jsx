import React from 'react';
import PropTypes from 'prop-types';
import {Provider} from 'react-redux';
import {createStore, combineReducers} from 'redux';
import {IntlProvider, injectIntl} from 'react-intl';

// 02Engine 组织画板：直接接 github:02engine/scratch-paint，取其导出的
// PaintEditor 组件与 ScratchPaintReducer。与 Bilup 画板同构，是一块独立画板，
// 使用独立 Redux store，不污染宿主画板的 paper/工具状态。
import O2EnginePaintEditor, {ScratchPaintReducer} from 'scratch-paint-02engine';

const rootReducer = combineReducers({
    scratchPaint: ScratchPaintReducer
});

const toReduxTheme = theme => (theme === 'dark' || theme === 'light') ? theme : 'default';

class O2EnginePaintStudio extends React.Component {
    constructor (props) {
        super(props);
        // store 只建一次。绝不在 componentDidUpdate 里重建：重建会让所有 mode 容器
        // 重新 connect，正在激活的工具在 deactivateTool() 时 this.tool 尚未初始化，
        // 触发 "Cannot read properties of undefined (reading 'remove')" 崩溃。
        this.store = createStore(rootReducer);
        this.lastTheme = props.theme;
        this.lastImageId = props.imageId;
        this.handleUpdateImage = this.handleUpdateImage.bind(this);
        this.applyTheme(props.theme);
    }

    applyTheme (theme) {
        try {
            this.store.dispatch({type: 'scratch-paint/theme/SET_THEME', theme: toReduxTheme(theme)});
        } catch (e) { /* ignore */ }
    }

    componentDidUpdate () {
        // 宿主深/浅色主题切换时同步到 02Engine 画板的 theme reducer 与画布。
        if (this.props.theme !== this.lastTheme) {
            this.lastTheme = this.props.theme;
            this.applyTheme(this.props.theme);
        }
        // 切换造型/角色时由外层 imageId 版本号触发重新导入，不重建 store。
        if (this.props.imageId !== this.lastImageId) {
            this.lastImageId = this.props.imageId;
        }
    }

    handleUpdateImage (isVector, image, rotationCenterX, rotationCenterY) {
        this.props.onUpdateImage(isVector, image, rotationCenterX, rotationCenterY);
    }

    render () {
        const {
            image, imageId, name, theme, rotationCenterX, rotationCenterY,
            rtl, width, height, customFonts, fontInlineFn, onUpdateName, intl
        } = this.props;
        // 复用宿主 GUI 的 IntlProvider messages，不新增自建 l10n；
        // key=locale 使宿主切换语言时 02Engine 的 injectIntl 组件随之重渲染。
        const locale = intl && intl.locale ? intl.locale : 'en';
        const messages = intl && intl.messages ? intl.messages : {};
        return (
            <Provider store={this.store}>
                <IntlProvider
                    key={locale}
                    locale={locale}
                    defaultLocale="en"
                    messages={messages}
                >
                    <O2EnginePaintEditor
                        image={image}
                        imageId={imageId}
                        name={name}
                        theme={theme}
                        rotationCenterX={rotationCenterX}
                        rotationCenterY={rotationCenterY}
                        rtl={rtl}
                        width={width}
                        height={height}
                        customFonts={customFonts}
                        fontInlineFn={fontInlineFn}
                        onUpdateImage={this.handleUpdateImage}
                        onUpdateName={onUpdateName}
                    />
                </IntlProvider>
            </Provider>
        );
    }
}

O2EnginePaintStudio.propTypes = {
    image: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(HTMLImageElement)]),
    imageId: PropTypes.string,
    name: PropTypes.string,
    theme: PropTypes.oneOf(['light', 'dark']),
    rotationCenterX: PropTypes.number,
    rotationCenterY: PropTypes.number,
    rtl: PropTypes.bool,
    width: PropTypes.number,
    height: PropTypes.number,
    customFonts: PropTypes.array,
    fontInlineFn: PropTypes.func,
    onUpdateImage: PropTypes.func.isRequired,
    onUpdateName: PropTypes.func,
    intl: PropTypes.object
};

export default injectIntl(O2EnginePaintStudio);
