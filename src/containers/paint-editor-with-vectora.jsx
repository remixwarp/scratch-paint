import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';

import BasePaintEditor from './tw-paint-editor-wrapper.jsx';
import VectoraEditor from '../components/vectora-editor/vectora-editor.jsx';
import BilupPaintStudio from './bilup-paint-studio.jsx';
import O2EnginePaintStudio from './o2engine-paint-studio.jsx';
import styles from './paint-editor-with-vectora.css';

/**
 * 外层包装：在原造型/背景画板之上新增「Editor」矢量画板切换。
 * - 原画笔功能完全保留，默认显示
 * - 编辑器切换下拉框作为行内控件嵌入「转换为位图 / 转换为矢量」按钮右侧同一栏（画布底部工具栏），
 *   不再浮动遮盖画板；两种模式下都可见，可随时切回
 * - 双向实时同步枢纽：
 *   1) 维护权威 SVG(liveSvg)：Scratch 画板每次回写都缓存下来，切到 Editor 时用它初始化，
 *      不再依赖可能过期的 props.image（GUI 的 shouldComponentUpdate 只比 imageId，编辑内容时不变）
 *   2) Vectora 编辑回写时更新 liveSvg 并递增 syncKey，强制 Scratch 画板(paper-canvas)重载最新内容
 *   3) 用 source 标记区分回写来源，避免「Editor→宿主→Editor」回环与撤销栈被重置
 * - 主题与原编辑器保持一致（dark/light）
 */
class PaintEditorWithVectora extends React.Component {
    constructor (props) {
        super(props);
        // RW: 恢复上次选择的造型编辑器（scratch / editor / bilup / 02engine），刷新后直接进入该编辑器
        var savedMode = 'scratch';
        try {
            var sm = localStorage.getItem('rw_paint_mode');
            if (sm === 'scratch' || sm === 'editor' || sm === 'bilup' || sm === '02engine') savedMode = sm;
        } catch (e) { /* ignore */ }
        this.state = {
            mode: savedMode,
            liveSvg: typeof props.image === 'string' ? props.image : '',
            syncKey: 0,
            // Bilup / 02Engine 用稳定 imageId（不带 syncKey），单独用版本号强制其在切回时重载最新 SVG。
            bilupSyncKey: 0,
            o2SyncKey: 0,
            source: 'host' // 'host' | 'scratch' | 'vectora' | 'bilup' | 'o2engine'
        };
        this.handleScratchUpdate = this.handleScratchUpdate.bind(this);
        this.handleVectoraUpdate = this.handleVectoraUpdate.bind(this);
        this.handleBilupUpdate = this.handleBilupUpdate.bind(this);
        this.handleO2EngineUpdate = this.handleO2EngineUpdate.bind(this);
        this.handleClassic = this.handleClassic.bind(this);
        this.handleVectora = this.handleVectora.bind(this);
        this.handleModeChange = this.handleModeChange.bind(this);
    }

    componentDidUpdate (prevProps) {
        // 切换造型/角色：用宿主的全新 image 重置权威缓存
        if (prevProps.imageId !== this.props.imageId) {
            this.setState({
                liveSvg: typeof this.props.image === 'string' ? this.props.image : '',
                source: 'host'
            });
        } else if (typeof this.props.image === 'string' &&
                   this.props.image !== prevProps.image &&
                   this.state.source !== 'scratch') {
            // 宿主 image 被外部更新（撤销/重做/外部改造型），且不是我们刚写的 Scratch 内容 -> 采纳
            this.setState({liveSvg: this.props.image, source: 'host'});
        }
    }

    // Scratch 原生画板编辑回写：缓存最新内容，同时照常写入 VM。
    // 位图造型回写的是 dataURL，同样是 string，也必须缓存，否则切到 Bilup 会用旧内容。
    handleScratchUpdate (isVector, image, rotationCenterX, rotationCenterY) {
        if (typeof image === 'string') {
            this.setState({liveSvg: image, source: 'scratch'});
        }
        this.props.onUpdateImage(isVector, image, rotationCenterX, rotationCenterY);
    }

    // Editor(Vectora) 编辑回写：更新权威 SVG + 递增 syncKey 强制 Scratch 画板重载
    handleVectoraUpdate (isVector, svg, rotationCenterX, rotationCenterY) {
        if (typeof svg === 'string') {
            this.setState(state => ({
                liveSvg: svg,
                source: 'vectora',
                syncKey: state.syncKey + 1
            }));
        }
        this.props.onUpdateImage(isVector, svg, rotationCenterX, rotationCenterY);
    }

    // Bilup 依赖画板编辑回写：更新权威 SVG，但不递增任何重载版本号。
    // 递增会让正在编辑的 Bilup 自己重新导入 / store 重建 -> deactivateTool 崩溃。
    handleBilupUpdate (isVector, svg, rotationCenterX, rotationCenterY) {
        if (typeof svg === 'string') {
            this.setState({liveSvg: svg, source: 'bilup'});
        }
        this.props.onUpdateImage(isVector, svg, rotationCenterX, rotationCenterY);
    }

    // 02Engine 画板编辑回写：更新权威 SVG，但不递增任何重载版本号。
    // 递增会让正在编辑的 02Engine 自己重新导入 / store 重建 -> deactivateTool 崩溃。
    handleO2EngineUpdate (isVector, svg, rotationCenterX, rotationCenterY) {
        if (typeof svg === 'string') {
            this.setState({liveSvg: svg, source: 'o2engine'});
        }
        this.props.onUpdateImage(isVector, svg, rotationCenterX, rotationCenterY);
    }

    handleClassic () {
        try { localStorage.setItem('rw_paint_mode', 'scratch'); } catch (e) { /* ignore */ }
        // 切回 Scratch：先卸载覆盖层（Bilup/Editor 卸载时 paper.remove() 会清空全局
        // paper.project），在 commit 完成的回调里再递增 syncKey 触发 Scratch 重新导入。
        // 若与卸载同批更新，Scratch 刚导入的内容会被随后的 paper.remove() 清掉 -> 空白。
        this.setState({mode: 'scratch'}, () => {
            this.setState(state => ({syncKey: state.syncKey + 1}));
        });
    }

    handleVectora () {
        try { localStorage.setItem('rw_paint_mode', 'editor'); } catch (e) { /* ignore */ }
        this.setState(state => ({mode: 'editor', syncKey: state.syncKey + 1}));
    }

    handleBilup () {
        try { localStorage.setItem('rw_paint_mode', 'bilup'); } catch (e) { /* ignore */ }
        // 递增 bilupSyncKey 让 Bilup 的 imageId 变化，强制它重新导入当前 liveSvg
        // （Scratch/Editor 里刚编辑的内容）。只在切入时递增，编辑回写时不递增。
        this.setState(state => ({mode: 'bilup', bilupSyncKey: state.bilupSyncKey + 1}));
    }

    handleO2Engine () {
        try { localStorage.setItem('rw_paint_mode', '02engine'); } catch (e) { /* ignore */ }
        // 递增 o2SyncKey 让 02Engine 的 imageId 变化，强制其重新导入当前 liveSvg
        // （Scratch/Editor/Bilup 里刚编辑的内容）。只在切入时递增，编辑回写时不递增。
        this.setState(state => ({mode: '02engine', o2SyncKey: state.o2SyncKey + 1}));
    }

    handleModeChange (event) {
        var v = event.target.value;
        // 只有真正切换到不同编辑器时才做宿主 tab 强制刷新；选中当前项不刷新。
        var changed = v !== this.state.mode;
        if (v === 'editor') this.handleVectora();
        else if (v === 'bilup') this.handleBilup();
        else if (v === '02engine') this.handleO2Engine();
        else this.handleClassic();
        if (changed && typeof this.props.onRefreshTab === 'function') {
            // 让宿主先切到声音 tab 再瞬间切回造型/背景 tab，触发画板完整重新挂载，
            // 彻底规避多画板共用 paper 全局单例时的状态残留。
            this.props.onRefreshTab();
        }
    }

    renderModeControls (theme) {
        const {mode} = this.state;
        return (
            <div className={classNames(styles.modeControls, styles.inline, styles[theme])}>
                <span className={styles.dockLabel}>Editor</span>
                <select
                    className={classNames(styles.modeSelect, styles[theme])}
                    value={mode}
                    title="Switch paint editor: Scratch, Editor (vector), Bilup or 02Engine"
                    aria-label="Paint editor"
                    onChange={this.handleModeChange}
                >
                    <option value="scratch">Scratch</option>
                    <option value="editor">Editor (Vector)</option>
                    <option value="bilup">Bilup</option>
                    <option value="02engine">02Engine</option>
                </select>
            </div>
        );
    }

    render () {
        const {mode, liveSvg, syncKey, bilupSyncKey, o2SyncKey, source} = this.state;
        const theme = this.props.theme === 'light' || this.props.theme === 'dark' ? this.props.theme : 'dark';
        const image = liveSvg || this.props.image;
        // imageId 带同步版本号：Vectora 编辑后强制 paper-canvas 重新载入权威 SVG
        const imageId = `${this.props.imageId || ''}-rw${syncKey}`;
        // Bilup 用独立版本号：切入 Bilup 时递增，强制其重新导入当前造型；
        // 编辑回写时不递增，避免自身反复重载 / store 重建崩溃。
        const bilupImageId = `${this.props.imageId || ''}-bilup${bilupSyncKey}`;
        // 02Engine 使用独立版本号：切入时递增以导入当前造型，编辑回写时不递增。
        const o2ImageId = `${this.props.imageId || ''}-o2${o2SyncKey}`;
        return (
            <div className={styles.wrapper}>
                <BasePaintEditor
                    {...this.props}
                    image={image}
                    imageId={imageId}
                    onUpdateImage={this.handleScratchUpdate}
                    modeControls={this.renderModeControls(theme)}
                />
                {mode === 'editor' ? (
                    <div className={classNames(styles.overlay, styles[theme])}>
                        <VectoraEditor
                            image={image}
                            imageId={imageId}
                            source={source}
                            name={this.props.name}
                            theme={theme}
                            rotationCenterX={this.props.rotationCenterX}
                            rotationCenterY={this.props.rotationCenterY}
                            onUpdateImage={this.handleVectoraUpdate}
                        />
                        {/* 单文件矢量编辑器是 iframe 覆盖层，底层画板的下拉框被遮住，
                            这里在 iframe 之上浮动渲染同一个切换下拉框，保证三种模式都能切换。 */}
                        <div
                            className={styles.floatingControls}
                            style={{position: 'absolute', top: 8, right: 8, zIndex: 40}}
                        >
                            {this.renderModeControls(theme)}
                        </div>
                    </div>
                ) : null}
                {mode === 'bilup' ? (
                    <div className={classNames(styles.overlay, styles[theme])}>
                        <BilupPaintStudio
                            image={image}
                            imageId={bilupImageId}
                            name={this.props.name}
                            theme={theme}
                            rotationCenterX={this.props.rotationCenterX}
                            rotationCenterY={this.props.rotationCenterY}
                            rtl={this.props.rtl}
                            width={this.props.customStageSize && this.props.customStageSize.width}
                            height={this.props.customStageSize && this.props.customStageSize.height}
                            customFonts={this.props.customFonts}
                            fontInlineFn={this.props.fontInlineFn}
                            onUpdateImage={this.handleBilupUpdate}
                            onUpdateName={this.props.onUpdateName}
                            modeControls={this.renderModeControls(theme)}
                        />
                    </div>
                ) : null}
                {mode === '02engine' ? (
                    <div className={classNames(styles.overlay, styles[theme])}>
                        <O2EnginePaintStudio
                            image={image}
                            imageId={o2ImageId}
                            name={this.props.name}
                            theme={theme}
                            rotationCenterX={this.props.rotationCenterX}
                            rotationCenterY={this.props.rotationCenterY}
                            rtl={this.props.rtl}
                            width={this.props.customStageSize && this.props.customStageSize.width}
                            height={this.props.customStageSize && this.props.customStageSize.height}
                            customFonts={this.props.customFonts}
                            fontInlineFn={this.props.fontInlineFn}
                            onUpdateImage={this.handleO2EngineUpdate}
                            onUpdateName={this.props.onUpdateName}
                        />
                        {/* 02Engine 画板没有 modeControls 插槽，在覆盖层之上浮动渲染同一个切换下拉框，
                            保证四种模式都能随时切回。 */}
                        <div
                            className={styles.floatingControls}
                            style={{position: 'absolute', top: 8, right: 8, zIndex: 40}}
                        >
                            {this.renderModeControls(theme)}
                        </div>
                    </div>
                ) : null}
            </div>
        );
    }
}

PaintEditorWithVectora.propTypes = {
    image: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(HTMLImageElement)]),
    imageId: PropTypes.string,
    name: PropTypes.string,
    theme: PropTypes.string,
    rotationCenterX: PropTypes.number,
    rotationCenterY: PropTypes.number,
    rtl: PropTypes.bool,
    customStageSize: PropTypes.shape({
        width: PropTypes.number,
        height: PropTypes.number
    }),
    customFonts: PropTypes.array,
    fontInlineFn: PropTypes.func,
    onUpdateName: PropTypes.func,
    onUpdateImage: PropTypes.func.isRequired,
    onRefreshTab: PropTypes.func
};

export default PaintEditorWithVectora;
