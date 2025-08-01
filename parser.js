class SystemVarParser {
    constructor() {
        this.initializeElements();
        this.bindEvents();
        this.currentView = 'grid'; // 默认网格视图
    }

    initializeElements() {
        this.uploadArea = document.getElementById('uploadArea');
        this.fileInput = document.getElementById('fileInput');
        this.clearBtn = document.getElementById('clearBtn');
        this.resultsSection = document.getElementById('resultsSection');
        this.summaryInfo = document.getElementById('summaryInfo');
        this.namespaceTabs = document.getElementById('namespaceTabs');
        this.variablesGrid = document.getElementById('variablesGrid');
        this.errorMessage = document.getElementById('errorMessage');
        this.errorText = document.getElementById('errorText');
        
        this.parsedData = null;
        this.currentNamespace = null;
    }

    bindEvents() {
        this.uploadArea.addEventListener('click', () => this.fileInput.click());
        this.fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
        this.clearBtn.addEventListener('click', () => this.clearResults());
        
        // 拖拽上传
        this.uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.uploadArea.classList.add('dragover');
        });
        
        this.uploadArea.addEventListener('dragleave', () => {
            this.uploadArea.classList.remove('dragover');
        });
        
        this.uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            this.uploadArea.classList.remove('dragover');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.processFile(files[0]);
            }
        });

        // 视图切换事件绑定
        const viewToggle = document.querySelector('.view-toggle');
        if (viewToggle) {
            viewToggle.addEventListener('click', (e) => {
                if (e.target.classList.contains('toggle-btn')) {
                    viewToggle.querySelectorAll('.toggle-btn').forEach(btn => btn.classList.remove('active'));
                    e.target.classList.add('active');
                    this.currentView = e.target.dataset.view;
                    this.displayVariables();
                }
            });
        }
    }

    handleFileUpload(event) {
        const file = event.target.files[0];
        if (file) {
            this.processFile(file);
        }
    }

    processFile(file) {
        if (!file.name.endsWith('.xml') && !file.name.endsWith('.vsysvar')) {
            this.showError('请上传XML或.vsysvar文件');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(e.target.result, 'text/xml');
                
                if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
                    throw new Error('XML格式错误');
                }
                
                this.parseXML(xmlDoc);
                this.displayResults();
                this.clearBtn.style.display = 'inline-block';
            } catch (error) {
                this.showError('解析失败: ' + error.message);
            }
        };
        reader.readAsText(file);
    }

    parseXML(xmlDoc) {
        const namespaces = [];
        const systemVars = xmlDoc.getElementsByTagName('systemvariables')[0];
        
        if (!systemVars) {
            throw new Error('找不到systemvariables节点');
        }

        // 查找所有包含变量或结构体的命名空间
        const allNamespaces = xmlDoc.getElementsByTagName('namespace');
        
        for (let ns of allNamespaces) {
            const name = ns.getAttribute('name') || '';
            const comment = ns.getAttribute('comment') || '';
            
            // 检查是否有变量或结构体（只统计直接子节点）
            const variables = this.extractVariables(ns);
            const structs = this.extractStructs(ns);
            
            if (variables.length > 0 || structs.length > 0) {
                // 构建路径
                let path = name;
                let parent = ns.parentElement;
                while (parent && parent.tagName === 'namespace') {
                    const parentName = parent.getAttribute('name') || '';
                    path = parentName ? `${parentName}::${path}` : path;
                    parent = parent.parentElement;
                }
                
                const namespaceData = {
                    name: name,
                    path: path,
                    comment: comment,
                    variables: variables,
                    structs: structs
                };
                namespaces.push(namespaceData);
            }
        }
        
        this.parsedData = namespaces;
    }

    extractNamespaces(element, namespaces, parentPath) {
        // 使用直接子元素而不是所有后代元素，避免重复
        const namespaceElements = Array.from(element.children).filter(child => child.tagName === 'namespace');
        
        for (let ns of namespaceElements) {
            const name = ns.getAttribute('name') || '';
            const fullPath = parentPath ? `${parentPath}::${name}` : name;
            const comment = ns.getAttribute('comment') || '';
            
            // 检查是否有变量或结构体
            const variables = this.extractVariables(ns);
            const structs = this.extractStructs(ns);
            
            if (variables.length > 0 || structs.length > 0) {
                const namespaceData = {
                    name: name,
                    path: fullPath,
                    comment: comment,
                    variables: variables,
                    structs: structs
                };
                namespaces.push(namespaceData);
            }
            
            // 递归处理子命名空间
            this.extractNamespaces(ns, namespaces, fullPath);
        }
    }

    extractVariables(namespace) {
        const variables = [];
        // 只提取直接子节点的变量，避免从后代节点提取
        const variableElements = Array.from(namespace.children).filter(child => child.tagName === 'variable');
        
        for (let variable of variableElements) {
            const varData = {
                name: variable.getAttribute('name'),
                type: variable.getAttribute('type'),
                startValue: variable.getAttribute('startValue'),
                minValue: variable.getAttribute('minValue'),
                maxValue: variable.getAttribute('maxValue'),
                unit: variable.getAttribute('unit'),
                comment: variable.getAttribute('comment'),
                readOnly: variable.getAttribute('readOnly') === 'true',
                enumValues: this.extractEnumValues(variable)
            };
            variables.push(varData);
        }
        
        return variables;
    }

    extractStructs(namespace) {
        const structs = [];
        // 只提取直接子节点的结构体，避免从后代节点提取
        const structElements = Array.from(namespace.children).filter(child => child.tagName === 'struct');
        
        for (let struct of structElements) {
            const structData = {
                name: struct.getAttribute('name'),
                comment: struct.getAttribute('comment'),
                members: this.extractStructMembers(struct)
            };
            structs.push(structData);
        }
        
        return structs;
    }

    extractStructMembers(struct) {
        const members = [];
        // 只提取直接子节点的结构体成员
        const memberElements = Array.from(struct.children).filter(child => child.tagName === 'structMember');
        
        for (let member of memberElements) {
            members.push({
                name: member.getAttribute('name'),
                type: member.getAttribute('type'),
                bitcount: member.getAttribute('bitcount'),
                isSigned: member.getAttribute('isSigned') === 'true'
            });
        }
        
        return members;
    }

    extractEnumValues(variable) {
        const enumValues = [];
        const valueTable = variable.getElementsByTagName('valuetable')[0];
        
        if (valueTable) {
            const entries = valueTable.getElementsByTagName('valuetableentry');
            for (let entry of entries) {
                enumValues.push({
                    value: entry.getAttribute('value'),
                    description: entry.getAttribute('description'),
                    displayString: entry.getAttribute('displayString')
                });
            }
        }
        
        return enumValues;
    }

    displayResults() {
        this.resultsSection.style.display = 'block';
        this.errorMessage.style.display = 'none';
        
        this.displaySummary();
        this.createNamespaceTabs();
        this.displayVariables();
    }



    displaySummary() {
        let totalVariables = 0;
        let totalNamespaces = 0;
        let enumVariables = 0;
        
        // 只统计有变量的命名空间，避免统计空命名空间
        this.parsedData.forEach(ns => {
            if (ns.variables.length > 0) {
                totalNamespaces++;
                totalVariables += ns.variables.length;
                enumVariables += ns.variables.filter(v => v.enumValues.length > 0).length;
            }
        });

        this.summaryInfo.innerHTML = `
            <div class="summary-grid">
                <div class="summary-item">
                    <div class="value">${totalNamespaces}</div>
                    <div class="label">命名空间</div>
                </div>
                <div class="summary-item">
                    <div class="value">${totalVariables}</div>
                    <div class="label">变量总数</div>
                </div>
                <div class="summary-item">
                    <div class="value">${enumVariables}</div>
                    <div class="label">枚举变量</div>
                </div>
            </div>
        `;
    }

    createNamespaceTabs() {
        this.namespaceTabs.innerHTML = '';
        
        this.parsedData.forEach((ns, index) => {
            const tab = document.createElement('button');
            tab.className = 'tab';
            tab.textContent = ns.name || 'root';
            tab.addEventListener('click', () => this.switchNamespace(index));
            
            if (index === 0) {
                tab.classList.add('active');
                this.currentNamespace = 0;
            }
            
            this.namespaceTabs.appendChild(tab);
        });
    }

    switchNamespace(index) {
        document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
        document.querySelectorAll('.tab')[index].classList.add('active');
        this.currentNamespace = index;
        this.displayVariables();
    }

    displayVariables() {
        if (this.currentNamespace === null) return;
        
        const namespace = this.parsedData[this.currentNamespace];
        this.variablesGrid.innerHTML = '';
        
        if (this.currentView === 'tree') {
            this.displayTreeView(namespace);
        } else {
            // 显示变量
            namespace.variables.forEach(variable => {
                const card = this.createVariableCard(variable);
                this.variablesGrid.appendChild(card);
            });
            
            // 显示结构体
            namespace.structs.forEach(struct => {
                const card = this.createStructCard(struct);
                this.variablesGrid.appendChild(card);
            });
        }
    }

    displayTreeView(namespace) {
        const treeContainer = document.createElement('div');
        treeContainer.className = 'tree-container';
        
        // 创建根节点
        const rootNode = document.createElement('div');
        rootNode.className = 'tree-root';
        rootNode.innerHTML = `
            <div class="tree-header" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
                <span>📁 ${namespace.path || namespace.name}</span>
                <span class="tree-count">(${namespace.variables.length + namespace.structs.length} items)</span>
            </div>
            <div class="tree-content">
                ${this.createTreeContent(namespace)}
            </div>
        `;
        
        treeContainer.appendChild(rootNode);
        this.variablesGrid.appendChild(treeContainer);
    }

    createTreeContent(namespace) {
        let content = '';
        
        // 变量文件夹
        if (namespace.variables.length > 0) {
            content += `
                <div class="tree-folder" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
                    <span>📁 系统变量 (${namespace.variables.length})</span>
                    <span class="tree-arrow">▶</span>
                </div>
                <div class="tree-folder-content">
                    ${namespace.variables.map(variable => this.createTreeVariable(variable)).join('')}
                </div>
            `;
        }
        
        // 结构体文件夹
        if (namespace.structs.length > 0) {
            content += `
                <div class="tree-folder" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
                    <span>📁 结构体定义 (${namespace.structs.length})</span>
                    <span class="tree-arrow">▶</span>
                </div>
                <div class="tree-folder-content">
                    ${namespace.structs.map(struct => this.createTreeStruct(struct)).join('')}
                </div>
            `;
        }
        
        return content;
    }

    createTreeVariable(variable) {
        const typeIcon = this.getTypeIcon(variable.type);
        return `
            <div class="tree-item" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
                <span>${typeIcon}</span>
                <span class="tree-name">${variable.name}</span>
                <span class="tree-type">${variable.type}</span>
                ${variable.readOnly ? '<span class="tree-readonly">🔒</span>' : ''}
            </div>
            <div class="tree-details" style="display: none;">
                <div><strong>初始值:</strong> ${variable.startValue || '-'}</div>
                <div><strong>范围:</strong> ${variable.minValue || '-'} ~ ${variable.maxValue || '-'}</div>
                <div><strong>单位:</strong> ${variable.unit || '-'}</div>
                ${variable.comment ? `<div><strong>描述:</strong> ${variable.comment}</div>` : ''}
                ${variable.enumValues.length > 0 ? `
                    <div><strong>枚举值:</strong></div>
                    <ul>
                        ${variable.enumValues.map(e => `<li>${e.value} - ${e.description || e.displayString}</li>`).join('')}
                    </ul>
                ` : ''}
            </div>
        `;
    }

    createTreeStruct(struct) {
        return `
            <div class="tree-item" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
                <span>🔧</span>
                <span class="tree-name">${struct.name}</span>
                <span class="tree-type">struct</span>
            </div>
            <div class="tree-details" style="display: none;">
                ${struct.comment ? `<div><strong>描述:</strong> ${struct.comment}</div>` : ''}
                <div><strong>成员变量:</strong></div>
                <ul>
                    ${struct.members.map(m => `
                        <li>${m.name}: ${m.type} (${m.bitcount}位${m.isSigned ? '有符号' : '无符号'})</li>
                    `).join('')}
                </ul>
            </div>
        `;
    }

    getTypeIcon(type) {
        const iconMap = {
            'int': '🔢',
            'float': '🔢',
            'double': '🔢',
            'string': '📝',
            'bool': '✅',
            'enum': '🔢'
        };
        return iconMap[type] || '📊';
    }

    createVariableCard(variable) {
        const card = document.createElement('div');
        card.className = 'variable-card';
        
        let details = `
            <div class="variable-header">
                <div class="variable-name">${variable.name}</div>
                <div class="variable-type">${variable.type}</div>
            </div>
            <div class="variable-details">
                ${variable.startValue ? `<div class="variable-detail"><span class="label">初始值:</span><span>${variable.startValue}</span></div>` : ''}
                ${variable.minValue ? `<div class="variable-detail"><span class="label">最小值:</span><span>${variable.minValue}</span></div>` : ''}
                ${variable.maxValue ? `<div class="variable-detail"><span class="label">最大值:</span><span>${variable.maxValue}</span></div>` : ''}
                ${variable.unit ? `<div class="variable-detail"><span class="label">单位:</span><span>${variable.unit}</span></div>` : ''}
                ${variable.comment ? `<div class="variable-detail"><span class="label">描述:</span><span>${variable.comment}</span></div>` : ''}
                ${variable.readOnly ? `<div class="variable-detail"><span class="label">只读:</span><span>是</span></div>` : ''}
            </div>
        `;

        if (variable.enumValues.length > 0) {
            details += `
                <div class="enum-values">
                    <div class="enum-title">枚举值:</div>
                    <div class="enum-list">
                        ${variable.enumValues.map(enumVal => `
                            <div class="enum-item">
                                <span class="enum-value">${enumVal.value}</span>
                                <span>${enumVal.description || enumVal.displayString}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        card.innerHTML = details;
        return card;
    }

    createStructCard(struct) {
        const card = document.createElement('div');
        card.className = 'variable-card';
        
        let details = `
            <div class="variable-header">
                <div class="variable-name">${struct.name}</div>
                <div class="variable-type">struct</div>
            </div>
            ${struct.comment ? `<div class="variable-detail"><span class="label">描述:</span><span>${struct.comment}</span></div>` : ''}
        `;

        if (struct.members.length > 0) {
            details += `
                <div class="enum-values">
                    <div class="enum-title">成员:</div>
                    <div class="enum-list">
                        ${struct.members.map(member => `
                            <div class="enum-item">
                                <span class="enum-value">${member.name}</span>
                                <span>${member.type} (${member.bitcount}位${member.isSigned ? '有符号' : '无符号'})</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        card.innerHTML = details;
        return card;
    }

    showError(message) {
        this.errorText.textContent = message;
        this.errorMessage.style.display = 'flex';
        this.resultsSection.style.display = 'none';
    }

    clearResults() {
        this.parsedData = null;
        this.currentNamespace = null;
        this.resultsSection.style.display = 'none';
        this.errorMessage.style.display = 'none';
        this.clearBtn.style.display = 'none';
        this.fileInput.value = '';
    }
}

// 初始化应用
document.addEventListener('DOMContentLoaded', () => {
    new SystemVarParser();
});