import React from 'react';
import PropTypes from 'prop-types';
import {Provider} from 'react-redux';
import {createStore, combineReducers} from 'redux';
import {IntlProvider, injectIntl} from 'react-intl';

// Bilup 组织编辑器依赖：直接接 github:Bilup/scratch-paint，取其导出的
// PaintEditor 组件与 ScratchPaintReducer。这是「一块独立画板」，不是完整编辑器。
import BilupPaintEditor, {ScratchPaintReducer, localMessages} from 'scratch-paint-bilup';

const rootReducer = combineReducers({
    scratchPaint: ScratchPaintReducer
});

/**
 * 合并文案：宿主 GUI 已把 paintEditorMessages 合进 intl.messages，
 * 这里再补 Bilup 仓库新增工具（sussy/triangle/roundedRect 等）的中文——
 * 由 scratch-paint-bilup 导出的 localMessages 提供。只在缺失时补，不覆盖权威译文。
 */
function mergeMessages (messages) {
    const merged = Object.assign({}, messages || {});
    const patch = localMessages && (localMessages['zh-cn'] || localMessages['zh-CN']);
    if (patch) {
        Object.keys(patch).forEach(id => {
            if (!merged[id]) merged[id] = patch[id];
        });
    }
    return merged;
}

class BilupPaintStudio extends React.Component {
    constructor (props) {
        super(props);
        // store 只建一次。绝不在 componentDidUpdate 里重建：重建会让所有 mode 容器
        // 重新 connect，正在激活的工具在 deactivateTool() 时 this.tool 尚未初始化，
        // 触发 "Cannot read properties of undefined (reading 'remove')" 崩溃。
        this.store = createStore(rootReducer);
        this.lastImageId = props.imageId;
        this.handleUpdateImage = this.handleUpdateImage.bind(this);
        this.applyTheme(props.theme);
    }

    applyTheme (theme) {
        const t = theme === 'dark' || theme === 'light' ? theme : 'default';
        try {
            this.store.dispatch({type: 'scratch-paint/theme/SET_THEME', theme: t});
        } catch (e) { /* ignore */ }
    }

    componentDidUpdate () {
        // imageId 变化由 Bilup 自己的 image prop 机制处理重新导入，不重建 store。
        // pwv 传给本组件的 imageId 已去掉 syncKey 抖动，只有真正切换造型才变。
        if (this.props.imageId !== this.lastImageId) {
            this.lastImageId = this.props.imageId;
        }
        // 主题随宿主切换
        this.applyTheme(this.props.theme);
    }

    handleUpdateImage (isVector, image, rotationCenterX, rotationCenterY) {
        this.props.onUpdateImage(isVector, image, rotationCenterX, rotationCenterY);
    }

    render () {
        const {
            image, imageId, name, theme, rotationCenterX, rotationCenterY,
            rtl, width, height, customFonts, fontInlineFn, onUpdateName, intl,
            modeControls
        } = this.props;
        // 从 GUI 的 IntlProvider context 拿当前 locale/messages，再显式包一层
        // IntlProvider 给 Bilup。key=locale：宿主切换语言时 provider 重建，
        // Bilup 的 injectIntl 组件随之重渲染，实现动态切换（无需刷新）。
        const locale = intl && intl.locale ? intl.locale : 'en';
        const messages = mergeMessages(intl && intl.messages);
        return (
            <Provider store={this.store}>
                <IntlProvider
                    key={locale}
                    locale={locale}
                    defaultLocale="en"
                    messages={messages}
                >
                    <BilupPaintEditor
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
                        modeControls={modeControls}
                    />
                </IntlProvider>
            </Provider>
        );
    }
}

BilupPaintStudio.propTypes = {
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
    modeControls: PropTypes.node,
    intl: PropTypes.object
};

export default injectIntl(BilupPaintStudio);
