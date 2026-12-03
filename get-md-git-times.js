#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const crc = require("crc");
const moment = require("moment");

const md5 = (str) => crc.crc32(str);
/**
 * 递归获取目录下所有md文件
 * @param {string} dir 目录路径
 * @param {string[]} fileList 文件列表
 * @returns {string[]} md文件路径数组
 */
function getAllMdFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);

  files.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      // Skip repository metadata, isolated checkouts and dependencies.
      if (![".git", ".worktrees", "node_modules"].includes(file)) {
        getAllMdFiles(filePath, fileList);
      }
    } else if (path.extname(file) === ".md") {
      fileList.push(filePath);
    }
  });

  return fileList;
}

/**
 * 将文件路径转换为MD5格式的key
 * @param {string} filePath 文件路径
 * @returns {string} MD5格式的key
 */
function convertPathToMd5Key(path) {
  path = path.replace(/\.md$/, "");
  const tag = "/blog";
  const idx = path.indexOf(tag);
  const relPath = idx !== -1 ? path.slice(idx + tag.length) : path;
  return relPath
    .split("/")
    .filter((i) => !!i)
    .map((item) => md5(item))
    .join("/");
}

function getCommitDates(filePath) {
  try {
    // 仓库根路径
    const gitRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      cwd: path.dirname(path.resolve(filePath)),
    }).trim();

    // 绝对路径 & 相对路径
    const absPath = fs.realpathSync(filePath);
    const relPath = path.relative(gitRoot, absPath);

    // ⚠️ 在仓库根目录执行命令
    const options = { cwd: gitRoot, encoding: "utf8" };

    // 检查是否被跟踪
    execFileSync("git", ["ls-files", "--error-unmatch", "--", relPath], options);

    // Follow renames so a renamed article retains its original publication date.
    const result = execFileSync(
      "git", ["log", "--follow", "--format=%cI", "--", relPath],
      options
    ).trim().split("\n").filter(Boolean);

    const shallow = execFileSync("git", ["rev-parse", "--is-shallow-repository"], options).trim() === "true";
    return result.length ? {
      published: shallow ? null : result.at(-1),
      modified: result[0],
    } : null;
  } catch (error) {
    console.warn(`❌ 无法获取 ${filePath} 的提交时间: ${error.message}`);
    return null;
  }
}

function getLastCommitTime(filePath) {
  return getCommitDates(filePath)?.modified || null;
}

/**
 * Collect first/latest commit dates; publication is unknown in shallow checkouts.
 */
function createMdGitDatesJson(targetDir) {
  console.log(`正在扫描目录: ${targetDir}`);

  // 获取所有md文件
  const mdFiles = getAllMdFiles(targetDir);
  console.log(`找到 ${mdFiles.length} 个md文件`);

  // 获取每个文件的git提交时间
  const result = {};
  let processedCount = 0;

  mdFiles.forEach((filePath) => {
    const relativePath = path.relative(targetDir, filePath);
    const dates = getCommitDates(filePath);

    // 将路径转换为MD5格式的key
    const md5Key = convertPathToMd5Key(relativePath);
    result[md5Key] = dates;
    processedCount++;

    if (processedCount % 10 === 0) {
      console.log(`已处理 ${processedCount}/${mdFiles.length} 个文件`);
    }
  });

  console.log(`\n处理完成！`);
  console.log(`共处理 ${mdFiles.length} 个文件`);

  // 显示统计信息
  const validTimes = Object.values(result).filter(
    (time) => time !== null
  ).length;
  console.log(`其中 ${validTimes} 个文件有git提交记录`);

  return result;
}

function createMdGitTimesJson(targetDir) {
  return Object.fromEntries(Object.entries(createMdGitDatesJson(targetDir)).map(
    ([key, dates]) => [key, dates ? moment(dates.modified).unix() : null],
  ));
}

module.exports = {
  getAllMdFiles,
  convertPathToMd5Key,
  getLastCommitTime,
  getCommitDates,
  createMdGitDatesJson,
  createMdGitTimesJson,
};
