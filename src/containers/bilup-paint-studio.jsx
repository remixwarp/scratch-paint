import React from 'react';
import PropTypes from 'prop-types';
import {Provider} from 'react-redux';
import {createStore, combineReducers} from 'redux';

// Bilup 组织编辑器依赖：直接接 github:Bilup/scratch-paint，取其导出的
// PaintEditor 组件与 ScratchPaintReducer。这是「一块独立画板」，不是完整编辑器。
// 注意：Bilup 的 reducer 比宿主多出 sussyMode / triangleMode / roundedRectMode /
// addonUtil 等分支，因此用它自己的 reducer 建一座独立 store，避免污染宿主的
// state.scratchPaint，也避免缺字段导致 mapStateToProps 崩溃。
import BilupPaintEditor, {ScratchPaintReducer} from 'scratch-paint-bilup';

// 与官方 playground 一致：reducer 挂在 state.scratchPaint 下。
const rootReducer = combineReducers({
    scratchPaint: ScratchPaintReducer
});

class BilupPaintStudio extends React.Component {
    constructor (props) {
        super(props);
        // 每块造型各自一座 store；imageId 变化时重建，清空 undo 栈与选区。
        this.store = createStore(rootReducer);
        this.lastImageId = props.imageId;
        this.handleUpdateImage = this.handleUpdateImage.bind(this);
    }

    componentDidUpdate () {
        // 切换造型/角色：换 store 让 Bilup 画板重新导入当前 SVG，避免残留上一块内容。
        if (this.props.imageId !== this.lastImageId) {
            this.lastImageId = this.props.imageId;
            this.store = createStore(rootReducer);
            this.forceUpdate();
        }
    }

    handleUpdateImage (isVector, image, rotationCenterX, rotationCenterY) {
        this.props.onUpdateImage(isVector, image, rotationCenterX, rotationCenterY);
    }

    render () {
        const {
            image, imageId, name, theme, rotationCenterX, rotationCenterY,
            rtl, width, height, customFonts, fontInlineFn, onUpdateName
        } = this.props;
        return (
            <Provider store={this.store}>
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
                />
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
    onUpdateName: PropTypes.func
};

export default BilupPaintStudio;
